// Optimistic balance for transactions that are signed but not yet confirmed.
//
// When a wallet returns a transaction hash, the sender's USDC balance drops by the amount at once
// ("pending"). The entry is removed when the chain confirms it (the balance is then re-read from
// chain), when it fails or is dropped (rolled back), or as soon as a live balance read already
// shows the new, lower balance (so the same amount is never taken off twice).
// Money you would receive is never added here: it only appears after the chain confirms it.

export interface PendingEntry {
  /** Transaction hash, lower case. */
  id: string
  address: string
  /** Amount leaving the wallet, in the token's smallest unit (USDC: 6 decimals). */
  raw: bigint
  /** The last real balance read before the transaction was signed. */
  baseline: bigint
}

const entries = new Map<string, PendingEntry>()
const listeners = new Set<() => void>()
let version = 0

const lc = (s: string) => s.toLowerCase()
function changed() { version++; listeners.forEach((cb) => cb()) }

export function subscribeLedger(cb: () => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
export const ledgerVersion = () => version

export function addPending(input: { id: string; address: string; raw: bigint; baseline: bigint }): void {
  if (input.raw <= 0n) return
  const id = lc(input.id)
  if (entries.has(id)) return
  entries.set(id, { id, address: lc(input.address), raw: input.raw, baseline: input.baseline })
  changed()
}

export function removePending(id: string): boolean {
  const ok = entries.delete(lc(id))
  if (ok) changed()
  return ok
}

export function hasPending(id: string): boolean {
  return entries.has(lc(id))
}

export function pendingTotal(address: string | undefined): bigint {
  if (!address) return 0n
  const a = lc(address)
  let sum = 0n
  for (const e of entries.values()) if (e.address === a) sum += e.raw
  return sum
}

export function listPending(address: string): PendingEntry[] {
  const a = lc(address)
  return [...entries.values()].filter((e) => e.address === a)
}

/** The balance to show: the real one minus what is on its way out. Never below zero. */
export function applyOptimistic(live: bigint, address: string | undefined): bigint {
  const out = pendingTotal(address)
  if (out === 0n) return live
  return live > out ? live - out : 0n
}

/**
 * Call with every real balance read. A pending entry whose baseline is higher than the live balance
 * is already reflected on chain, so it stops being subtracted.
 */
export function reconcileWithLive(address: string, live: bigint): void {
  let any = false
  for (const e of listPending(address)) {
    if (live < e.baseline) { entries.delete(e.id); any = true }
  }
  if (any) changed()
}

export function clearLedger(): void {
  entries.clear()
  changed()
}

export type PendingOutcome = 'success' | 'reverted' | 'dropped' | 'timeout'

export interface WatchDeps {
  /** Receipt status, or null while the transaction is not mined yet. */
  getReceipt: (hash: string) => Promise<{ status: 'success' | 'reverted'; blockNumber?: bigint } | null>
  /** True if the network still knows the transaction (queued or mined). */
  knowsTx: (hash: string) => Promise<boolean>
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  /** Resolves early when something suggests a check is worthwhile (a live chain event). */
  nudge?: () => Promise<void>
  dropAfterMs?: number
  giveUpAfterMs?: number
}

/** Poll until the transaction is mined, dropped, or we give up. Delays grow from 400 ms to 5 s. */
export async function resolvePending(hash: string, deps: WatchDeps): Promise<{ outcome: PendingOutcome; blockNumber?: bigint }> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const now = deps.now ?? Date.now
  const dropAfter = deps.dropAfterMs ?? 150_000
  const giveUp = deps.giveUpAfterMs ?? 600_000
  const start = now()
  const delays = [400, 800, 1_200, 2_000, 3_000, 4_000, 5_000]
  for (let i = 0; ; i++) {
    let receipt: Awaited<ReturnType<WatchDeps['getReceipt']>> = null
    try { receipt = await deps.getReceipt(hash) } catch { /* try again below */ }
    if (receipt) return { outcome: receipt.status === 'success' ? 'success' : 'reverted', blockNumber: receipt.blockNumber }
    const waited = now() - start
    if (waited >= dropAfter) {
      let known = true
      try { known = await deps.knowsTx(hash) } catch { /* unknown: keep waiting */ }
      if (!known) return { outcome: 'dropped' }
    }
    if (waited >= giveUp) return { outcome: 'timeout' }
    const wait = delays[Math.min(i, delays.length - 1)]
    await (deps.nudge ? Promise.race([sleep(wait), deps.nudge()]) : sleep(wait))
  }
}
