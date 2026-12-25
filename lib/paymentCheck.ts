// Checks that a chat payment card names a transaction the sender really sent (server only).
//
// "ok"       the transaction was sent by the claimed sender
// "mismatch" the transaction exists and was sent by someone else, or the hash is not a transaction hash: refuse for good
// "retry"    the Arc node does not show the transaction yet (it was only just sent) or could not be reached: try again shortly
//
// A payment card is saved right after the wallet sends the transaction, often before every node has it. That is not a
// reason to refuse the card, and it is not a reason to accept it either.

import { arcClient } from '@/server/arcRpc'

export type PaymentCheck = 'ok' | 'mismatch' | 'retry'

export interface PaymentCheckDeps {
  /** The transaction's sender, or null when the node does not know the transaction. May throw when the node is unreachable. */
  getSender: (hash: `0x${string}`) => Promise<string | null>
  sleep?: (ms: number) => Promise<void>
  attempts?: number
  delayMs?: number
}

const NOT_FOUND = /could not be found|not found/i

export async function checkPaymentSender(txHash: string, sender: string, deps: PaymentCheckDeps): Promise<PaymentCheck> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return 'mismatch'
  const attempts = deps.attempts ?? 3
  const delayMs = deps.delayMs ?? 800
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  for (let i = 0; i < attempts; i++) {
    try {
      const from = await deps.getSender(txHash as `0x${string}`)
      if (from) return from.toLowerCase() === sender.toLowerCase() ? 'ok' : 'mismatch'
    } catch (e) {
      if (!NOT_FOUND.test(String((e as Error)?.message))) { /* node unreachable or busy: same as "not yet" */ }
    }
    if (i < attempts - 1) await sleep(delayMs)
  }
  return 'retry'
}

/** The sender of a transaction on Arc, or null when the node does not know it (yet). */
async function arcTxSender(hash: `0x${string}`): Promise<string | null> {
  const client = await arcClient()
  try {
    return (await client.getTransaction({ hash })).from
  } catch (e) {
    if (NOT_FOUND.test(String((e as Error)?.message))) return null
    throw e
  }
}

let lookup: PaymentCheckDeps['getSender'] = arcTxSender
let timing: Pick<PaymentCheckDeps, 'attempts' | 'delayMs'> = {}

/** Tests only: answer "who sent this transaction" without the Arc node. Call with no arguments to go back to the node. */
export function setPaymentLookupForTests(fn?: PaymentCheckDeps['getSender'], opts: Pick<PaymentCheckDeps, 'attempts' | 'delayMs'> = {}): void {
  lookup = fn ?? arcTxSender
  timing = fn ? opts : {}
}

/** The check the chat route runs for a payment card, against the Arc node. */
export function verifyPaymentCard(txHash: string, sender: string): Promise<PaymentCheck> {
  return checkPaymentSender(txHash, sender, { getSender: (h) => lookup(h), ...timing })
}
