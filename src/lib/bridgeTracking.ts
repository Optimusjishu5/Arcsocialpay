// Follows a bridge after the page that started it is gone. A bridge shows "Processing" from the moment the
// source transaction is confirmed until the destination leg is delivered. The Bridge screen follows it while it
// stays open; this is the same check run from anywhere in the app, so a transfer still completes after you
// leave the screen, reload, or come back the next day. It asks the router that carried the transfer, and for
// Arc it also looks at the fill transaction on Arc itself. It never looks at your balance.

import type { TxRecord } from '../types/index'

export type BridgeProvider = 'Across' | 'LI.FI' | 'Relay'
export type BridgeCheck = 'done' | 'failed' | 'pending'

export interface BridgeRef {
  provider: BridgeProvider
  fromChainId: number
  /** Relay only: the status path the router gave when the route was quoted. */
  statusPath?: string
}

export interface BridgeDeps {
  /** GET a JSON document. Throws on a network error or a non-OK reply. */
  getJson: (url: string) => Promise<Record<string, unknown>>
  /**
   * Looks at the fill transaction on the destination chain. true: it succeeded there. false: it reverted.
   * null: not visible yet, or this app cannot read that chain, so the router's word is used.
   */
  verifyFill?: (chainId: number, txHash: string) => Promise<boolean | null>
}

/** Stop following a transfer this long after it was sent. */
export const FOLLOW_MAX_MS = 7 * 24 * 3_600_000

/** How often a transfer is checked: often at first, then less and less. */
export function checkIntervalMs(ageMs: number): number {
  return ageMs < 10 * 60_000 ? 15_000 : ageMs < 2 * 3_600_000 ? 60_000 : 5 * 60_000
}

const PROVIDER_RE = / via (Across|LI\.FI|Relay)\s*$/i

/** What router carried this record, read from the record itself. Null for other bridges (Circle, Sui). */
export function bridgeRefOf(t: TxRecord): BridgeRef | null {
  const m = PROVIDER_RE.exec(t.summary ?? '')
  if (!m) return null
  const raw = m[1].toLowerCase()
  const provider: BridgeProvider = raw === 'across' ? 'Across' : raw === 'relay' ? 'Relay' : 'LI.FI'
  return { provider, fromChainId: t.chainId, statusPath: t.statusPath }
}

/** The bridges of this wallet that are still in flight and still worth following. */
export function followable(history: readonly TxRecord[], wallet: string, now: number): TxRecord[] {
  const me = wallet.toLowerCase()
  return history.filter((t) =>
    t.kind === 'bridge' && t.direction === 'sent' && t.status === 'processing' &&
    t.fromAddress.toLowerCase() === me && now - t.timestamp <= FOLLOW_MAX_MS && bridgeRefOf(t) !== null)
}

const str = (v: unknown) => (typeof v === 'string' ? v : undefined)

export async function checkBridge(ref: BridgeRef, txHash: string, deps: BridgeDeps): Promise<BridgeCheck> {
  try {
    if (ref.provider === 'Across') {
      const d = await deps.getJson(`https://app.across.to/api/deposit/status?originChainId=${ref.fromChainId}&depositTxnRef=${txHash}`)
      const status = str(d.status)
      if (status === 'expired' || status === 'refunded') return 'failed'
      if (status !== 'filled') return 'pending'
      // The router says filled: also look at the fill itself on the destination chain when that chain can be read.
      const fill = str(d.fillTxnRef) ?? str(d.fillTx)
      const dest = Number(d.destinationChainId)
      if (fill && Number.isFinite(dest) && deps.verifyFill) {
        const ok = await deps.verifyFill(dest, fill)
        if (ok === false) return 'pending'
        if (ok === null) return 'pending'
      }
      return 'done'
    }
    if (ref.provider === 'LI.FI') {
      const d = await deps.getJson(`https://li.quest/v1/status?txHash=${txHash}&fromChain=${ref.fromChainId}`)
      const s = str(d.status)
      return s === 'DONE' ? 'done' : s === 'FAILED' ? 'failed' : 'pending'
    }
    if (!ref.statusPath || !ref.statusPath.startsWith('/')) return 'pending'
    const d = await deps.getJson(`https://api.relay.link${ref.statusPath}`)
    const s = str(d.status)
    return s === 'success' ? 'done' : s === 'failure' || s === 'refund' ? 'failed' : 'pending'
  } catch {
    // Not indexed yet, or the router was unreachable: still pending, and checked again soon.
    return 'pending'
  }
}
