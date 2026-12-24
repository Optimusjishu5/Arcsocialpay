'use client'

// Wallet sign-in for SocialPay AI. It reuses the existing SocialPay sign-in: one free signature (no gas) that
// names a single wallet, and lasts on this device. Nothing here asks for a key or a seed phrase.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSignTypedData, useSwitchChain, useAccount } from 'wagmi'
import { ARC_CHAIN_ID } from '../chains'
import { clearSession, readSession, signInOnce, type SignTyped } from '../lib/chatSession'

export type AiAuth = 'idle' | 'signing' | 'ready' | 'declined' | 'unavailable'

interface Flow { wallet: string; state: Exclude<AiAuth, 'ready'>; error: string }

export function useAiSession(address: `0x${string}`) {
  const { chainId } = useAccount()
  const { signTypedDataAsync } = useSignTypedData()
  const { switchChainAsync } = useSwitchChain()
  const [version, setVersion] = useState(0)
  const [flow, setFlow] = useState<Flow | null>(null)
  const chainRef = useRef(chainId)
  useEffect(() => { chainRef.current = chainId }, [chainId])

  const wallet = address.toLowerCase()
  // A different wallet never reuses another wallet's session or sign-in state.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const session = useMemo(() => readSession(address), [address, version])
  const mine = flow && flow.wallet === wallet ? flow : null
  const state: AiAuth = session ? 'ready' : (mine?.state ?? 'idle')

  /** Call from a tap, so mobile wallets are allowed to open. */
  const signIn = useCallback(async () => {
    setFlow({ wallet, state: 'signing', error: '' })
    const sign: SignTyped = async (args) => {
      if (chainRef.current !== ARC_CHAIN_ID) await switchChainAsync({ chainId: ARC_CHAIN_ID })
      return signTypedDataAsync(args as unknown as Parameters<typeof signTypedDataAsync>[0])
    }
    try {
      await signInOnce(address, sign, true)
      setFlow(null)
      setVersion((n) => n + 1)
    } catch (e) {
      const raw = String((e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message ?? '')
      const code = (e as { code?: number })?.code
      if (raw === 'unavailable') {
        setFlow({ wallet, state: 'unavailable', error: '' })
        return
      }
      setFlow({
        wallet,
        state: 'declined',
        error:
          code === 4001 || /reject|denied|cancel/i.test(raw) ? 'The request was cancelled in your wallet.'
            : raw.startsWith('refused: ') ? raw.slice('refused: '.length)
            : raw.slice(0, 140) || 'The wallet did not return a signature.',
      })
    }
  }, [address, wallet, signTypedDataAsync, switchChainAsync])

  /** The server turned the session down: forget it so the next tap signs in again. */
  const expire = useCallback(() => {
    clearSession()
    setFlow({ wallet, state: 'idle', error: 'Your sign-in expired. Sign in again to continue.' })
    setVersion((n) => n + 1)
  }, [wallet])

  return { session, state, error: mine?.error ?? '', signIn, expire }
}
