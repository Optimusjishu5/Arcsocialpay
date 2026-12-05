// A request card's Pay button asks the app to open the Pay screen with the details filled in.
import type { PayPrefill } from '../utils/payRequests'

export const OPEN_PAY_EVENT = 'socialpay:open-pay'

/** The values the Pay screen reads, in the shape the app already uses for payment links. */
export function payExtra(p: PayPrefill): Record<string, string> {
  const extra: Record<string, string> = { mode: 'send' }
  if (p.recipient) extra.recipient = p.recipient
  if (p.amount) extra.amount = p.amount
  if (p.memo) extra.memo = p.memo
  if (p.expiresAt) extra.exp = String(p.expiresAt)
  if (p.via) extra.via = p.via
  return extra
}

export function openPay(p: PayPrefill): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(OPEN_PAY_EVENT, { detail: { extra: payExtra(p) } }))
}
