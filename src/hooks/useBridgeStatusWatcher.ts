'use client'

import { useEffect } from 'react'
import { usePublicClient } from 'wagmi'
import { toast } from 'sonner'
import { ARC_CHAIN_ID } from '../chains'
import { appStore } from '../store/appStore'
import { emitChainEvent } from '../lib/arcLive'
import { bridgeRefOf, checkBridge, checkIntervalMs, followable } from '../lib/bridgeTracking'

async function getJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  return (await res.json()) as Record<string, unknown>
}

/**
 * Finishes bridges that were started from this wallet and are still "Processing", wherever you are in the
 * app and after a reload. Each one is checked with the router that carried it (and the fill on Arc), and turns
 * Completed or Failed as soon as that source says so.
 */
export function useBridgeStatusWatcher(address: string | undefined): void {
  const arc = usePublicClient({ chainId: ARC_CHAIN_ID })

  useEffect(() => {
    if (!address) return
    let alive = true
    const lastCheck = new Map<string, number>()
    const running = new Set<string>()

    const verifyFill = async (chainId: number, txHash: string): Promise<boolean | null> => {
      if (chainId !== ARC_CHAIN_ID || !arc) return true // other chains: the router's word
      try {
        const r = await arc.getTransactionReceipt({ hash: txHash as `0x${string}` })
        return r.status === 'success'
      } catch {
        return null // not visible yet
      }
    }

    async function tick() {
      const now = Date.now()
      for (const t of followable(appStore.getState().txHistory, address!, now)) {
        const key = t.txHash.toLowerCase()
        if (running.has(key) || now - (lastCheck.get(key) ?? 0) < checkIntervalMs(now - t.timestamp)) continue
        const ref = bridgeRefOf(t)
        if (!ref) continue
        lastCheck.set(key, now)
        running.add(key)
        const result = await checkBridge(ref, t.txHash, { getJson, verifyFill })
        running.delete(key)
        if (!alive) return
        if (result === 'done') {
          appStore.confirmTxRecord(t.txHash)
          emitChainEvent('wallet')
          toast.success(`Your bridge of ${t.amount} USDC arrived.`)
        } else if (result === 'failed') {
          appStore.failTxRecord(t.txHash)
          toast.error('A bridge was refunded or failed. Check the router for details.')
        }
      }
    }

    void tick()
    const timer = setInterval(() => void tick(), 15_000)
    const onVisible = () => { if (document.visibilityState === 'visible') void tick() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [address, arc])
}
