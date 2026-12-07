'use client'

import { useEffect } from 'react'
import { usePublicClient } from 'wagmi'
import { parseUnits } from 'viem'
import { toast } from 'sonner'
import { ARC_CHAIN_ID } from '../chains'
import { appStore } from '../store/appStore'
import { readBalance } from '../lib/balanceCache'
import { emitChainEvent, onChainEvent } from '../lib/arcLive'
import { addPending, removePending, resolvePending } from '../lib/pendingLedger'

const FRESH_MS = 15 * 60_000

/**
 * Follows every transaction this wallet has sent and not yet seen confirmed. Each one lowers the shown
 * balance at once ("pending"), then turns Confirmed, or Failed and rolled back, as soon as the chain
 * says so. It also picks up pending transactions again after a page reload.
 */
export function usePendingWatcher(address: string | undefined): void {
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })

  useEffect(() => {
    if (!address || !client) return
    const me = address.toLowerCase()
    const watched = new Set<string>()
    let alive = true

    const nudge = () => new Promise<void>((resolve) => {
      const off = onChainEvent(() => { off(); resolve() })
    })

    async function follow(hash: `0x${string}`) {
      const result = await resolvePending(hash, {
        getReceipt: async (h) => {
          try {
            const r = await client!.getTransactionReceipt({ hash: h as `0x${string}` })
            return { status: r.status, blockNumber: r.blockNumber }
          } catch (e) {
            // "not found" just means not mined yet; other errors are retried by the caller.
            if (e instanceof Error && /could not be found|not found/i.test(e.message)) return null
            throw e
          }
        },
        knowsTx: async (h) => {
          try { return !!(await client!.getTransaction({ hash: h as `0x${string}` })) } catch { return false }
        },
        nudge: () => Promise.race([nudge(), new Promise<void>((r) => setTimeout(r, 4_000))]),
      })
      if (!alive) return
      removePending(hash)
      if (result.outcome === 'success') {
        appStore.confirmTxRecord(hash, result.blockNumber !== undefined ? Number(result.blockNumber) : undefined)
      } else if (result.outcome === 'reverted') {
        appStore.failTxRecord(hash, result.blockNumber !== undefined ? Number(result.blockNumber) : undefined)
        toast.error('A transaction failed on chain. Your balance was restored.')
      } else if (result.outcome === 'dropped') {
        appStore.failTxRecord(hash)
        toast.error('A transaction was dropped by the network. Your balance was restored.')
      }
      // Re-read the balance and activity from chain now that the transaction has settled.
      emitChainEvent('wallet')
    }

    let lastHistory: unknown
    function scan() {
      const history = appStore.getState().txHistory
      if (history === lastHistory) return
      lastHistory = history
      const now = Date.now()
      for (const t of history) {
        if (t.status !== 'pending' || t.chainId !== ARC_CHAIN_ID || t.direction !== 'sent') continue
        if (t.fromAddress.toLowerCase() !== me) continue
        const key = t.txHash.toLowerCase()
        if (watched.has(key) || now - t.timestamp > FRESH_MS) continue
        watched.add(key)
        // Only USDC leaving Arc changes the balance shown on Home and Pay.
        if (t.symbol === undefined || t.symbol === 'USDC') {
          const baseline = readBalance(address)
          try {
            const raw = parseUnits(t.amount, 6)
            if (baseline !== undefined && raw > 0n) addPending({ id: key, address: me, raw, baseline })
          } catch { /* a record without a plain amount changes nothing optimistically */ }
        }
        void follow(t.txHash as `0x${string}`)
      }
    }

    scan()
    const off = appStore.subscribe(scan)
    return () => { alive = false; off() }
  }, [address, client])
}
