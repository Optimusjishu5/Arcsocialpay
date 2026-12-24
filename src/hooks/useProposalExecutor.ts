'use client'

// Runs a confirmed SocialPay AI proposal through the same payment path as the Pay screen (the ArcSocialPay
// contract), so the user's own wallet signs. A proposal is checked again here before anything is sent, and it is
// reported as confirmed only when the chain confirmed the payment.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSocialPay } from './useSocialPay'
import { useUsdcBalance } from './useArcWallet'
import { isProposalExpired, revalidateProposal, type Proposal, type ProposalStatus } from '../lib/ai/proposals'

export interface Settled { id: string; status: Extract<ProposalStatus, 'confirmed' | 'failed'>; txHash?: string; error?: string }

export function useProposalExecutor(address: `0x${string}` | undefined, onSettled: (s: Settled) => void) {
  const pay = useSocialPay()
  const balance = useUsdcBalance(address)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<{ id: string; reason: string } | null>(null)
  const settledFor = useRef<string | null>(null)
  const onSettledRef = useRef(onSettled)
  useEffect(() => { onSettledRef.current = onSettled }, [onSettled])

  const execute = useCallback((p: Proposal) => {
    if (!address) { setRefusal({ id: p.id, reason: 'Connect your wallet first.' }); return }
    if (pay.isBusy) return
    const check = revalidateProposal(p, address)
    if (!check.ok) { setRefusal({ id: p.id, reason: check.reason }); return }
    if (isProposalExpired(check.value)) { setRefusal({ id: p.id, reason: 'This payment preview expired. Ask again to get a fresh one.' }); return }
    if (balance.known && balance.raw < BigInt(check.value.amountRaw)) {
      setRefusal({ id: p.id, reason: 'Your USDC balance is lower than this amount.' })
      return
    }
    setRefusal(null)
    settledFor.current = null
    pay.reset()
    setActiveId(p.id)
    // If this is refused (wrong network, for example) useSocialPay holds the reason and reports it as an error.
    pay.requestPay(check.value.recipient, check.value.amount, check.value.memo)
  }, [address, balance.known, balance.raw, pay])

  // Report the end of a payment once: confirmed only after the receipt, failed with the reason otherwise.
  useEffect(() => {
    if (!activeId || settledFor.current === activeId) return
    if (pay.isDone && pay.actionReceiptStatus === 'success' && pay.actionHash) {
      settledFor.current = activeId
      onSettledRef.current({ id: activeId, status: 'confirmed', txHash: pay.actionHash })
    } else if (pay.isError) {
      settledFor.current = activeId
      onSettledRef.current({ id: activeId, status: 'failed', error: pay.error?.message ?? 'The payment did not go through.' })
    }
  }, [activeId, pay.isDone, pay.isError, pay.actionReceiptStatus, pay.actionHash, pay.error])

  const clearRefusal = useCallback(() => setRefusal(null), [])

  return {
    activeId,
    status: pay.status,
    isBusy: pay.isBusy,
    explorerUrl: pay.explorerUrl,
    refusal,
    clearRefusal,
    execute,
  }
}
