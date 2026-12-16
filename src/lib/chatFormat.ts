// Pure helpers for the chat screen: day chips, times, payment card text, request links.
import { parsePayPrefill, type PayPrefill } from '../utils/payRequests'
import type { Message } from '../types/index'

/** "Nov 18", with the year only when it is not the current one. */
export function dayLabel(ts: number, now: number = Date.now()): string {
  const d = new Date(ts)
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  return d.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
}

/** 24-hour time such as 10:12. */
export function messageTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export type ChatRow =
  | { type: 'day'; key: string; label: string }
  | { type: 'msg'; key: string; msg: Message }

/** The messages in order, with a date chip before the first message of each day. */
export function withDayChips(messages: Message[], now: number = Date.now()): ChatRow[] {
  const rows: ChatRow[] = []
  let lastDay = ''
  for (const msg of messages) {
    const day = new Date(msg.createdAt).toDateString()
    if (day !== lastDay) {
      lastDay = day
      rows.push({ type: 'day', key: `day-${day}`, label: dayLabel(msg.createdAt, now) })
    }
    rows.push({ type: 'msg', key: msg.id, msg })
  }
  return rows
}

/** 0x9f2a...c41e */
export function shortHash(hash: string): string {
  return hash.length > 14 ? `${hash.slice(0, 6)}...${hash.slice(-4)}` : hash
}

/** USDC is a dollar, so the amount is also the dollar value. */
export function usdText(amount: string): string {
  const n = Number(amount)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n < 0.01) return '≈ < $0.01'
  return `≈ $${n.toFixed(2)}`
}

/** The fee line from the real fee in USDC, or '' while the receipt has not loaded. */
export function feeText(feeUsdc: number | null): string {
  if (feeUsdc === null || !Number.isFinite(feeUsdc)) return ''
  if (feeUsdc < 0.01) return 'fee < $0.01'
  return `fee ≈ $${feeUsdc.toFixed(2)}`
}

/** Fee in USDC from a receipt: gas used times the price paid, with 18 decimals of native USDC. */
export function feeFromReceipt(gasUsed: bigint, effectiveGasPrice: bigint): number {
  return Number((gasUsed * effectiveGasPrice) / 10n ** 12n) / 1e6
}

// ── Request and split messages ─────────────────────────────────────────────

const PAY_LINK = /(\S*\/\?pay=0x[0-9a-fA-F]{40}\S*)/

export interface RequestMessage {
  kind: 'request' | 'split'
  prefill: PayPrefill
  /** The line above the link. */
  label: string
  link: string
}

/** A chat message carries a request when it holds a valid payment link. */
export function parseRequestMessage(content: string): RequestMessage | null {
  const m = PAY_LINK.exec(content)
  if (!m) return null
  const link = m[1]
  const q = link.indexOf('?')
  const prefill = parsePayPrefill(q >= 0 ? link.slice(q) : '')
  if (!prefill.recipient) return null
  const label = content.replace(link, '').trim()
  return { kind: prefill.via === 'split' ? 'split' : 'request', prefill, label, link }
}

/** The text of a request or split message: a short line, then the link. */
export function buildRequestMessage(label: string, link: string): string {
  return `${label.trim()}\n${link}`
}

/** The status a payment card shows. The chain's receipt always wins over the status saved with the message. */
export function paymentStatusFromReceipt(
  receiptStatus: 'success' | 'reverted' | undefined,
  saved: 'pending' | 'confirmed' | 'failed',
): 'pending' | 'confirmed' | 'failed' {
  if (receiptStatus === 'success') return 'confirmed'
  if (receiptStatus === 'reverted') return 'failed'
  return saved
}
