// Checks for everything SocialPay AI prepares. Pure functions with no browser or server access, so the same
// code runs on the server (before a proposal is made) and in the browser (before Confirm is shown).
//
// The rules mirror ArcSocialPay.pay(): the recipient may not be the zero address, the contract itself, the
// USDC contract or the sender, the amount must be above zero, and the memo is at most 280 bytes.

import { getAddress, isAddress } from 'viem'
import { ARC_CHAIN_ID } from '@/chains'
import { getUsdc } from '@/onchain-facts'
import { parseUsdc } from '@/onchain-money'
import { SOCIAL_PAY_ADDRESS, SOCIAL_PAY_DEPLOYED_ADDRESS } from '@/contracts/arcSocialPay'

export const MAX_MEMO_BYTES = 280
export const MAX_POST_ID_BYTES = 128
const ZERO = '0x0000000000000000000000000000000000000000'

export type Field = 'recipient' | 'amount' | 'memo' | 'contract' | 'sender'

export type Check<T> =
  | { ok: true; value: T }
  | { ok: false; field: Field; reason: string }

export interface SendInput {
  recipient?: string | null
  amount?: string | null
  memo?: string | null
}

const blank = (v: string | null | undefined) => v === undefined || v === null || v.trim() === ''

/** Which of the two required details the user has not given yet. The memo is optional. */
export function missingSendFields(input: SendInput): ('recipient' | 'amount')[] {
  const out: ('recipient' | 'amount')[] = []
  if (blank(input.recipient)) out.push('recipient')
  if (blank(input.amount)) out.push('amount')
  return out
}

/** USDC amount as typed by a person: digits with at most six decimals. No signs, commas, exponents or units. */
export function parseSendAmount(value: string): Check<{ amount: string; raw: bigint }> {
  const v = value.trim()
  if (!/^\d+(\.\d{1,6})?$/.test(v)) {
    return { ok: false, field: 'amount', reason: 'The amount must be a plain number with at most 6 decimals, for example 5 or 2.50.' }
  }
  let raw: bigint
  try {
    raw = parseUsdc(v)
  } catch {
    return { ok: false, field: 'amount', reason: 'That amount could not be read.' }
  }
  if (raw <= 0n) return { ok: false, field: 'amount', reason: 'The amount must be greater than zero.' }
  return { ok: true, value: { amount: v, raw } }
}

export function memoBytes(memo: string): number {
  return new TextEncoder().encode(memo).length
}

/** The contract payments go through. It must be the known, verified deployment. */
export function paymentContract(): Check<`0x${string}`> {
  if (!isAddress(SOCIAL_PAY_ADDRESS)) {
    return { ok: false, field: 'contract', reason: 'Payments are unavailable: the SocialPay contract is not configured.' }
  }
  if (SOCIAL_PAY_ADDRESS.toLowerCase() !== SOCIAL_PAY_DEPLOYED_ADDRESS.toLowerCase()) {
    return { ok: false, field: 'contract', reason: 'Payments are unavailable: the SocialPay contract in this app is not the verified deployment.' }
  }
  return { ok: true, value: getAddress(SOCIAL_PAY_ADDRESS) }
}

export interface ValidSend {
  recipient: `0x${string}`
  amount: string
  amountRaw: bigint
  memo: string
  contract: `0x${string}`
}

/** Full check of a send. `sender` is the wallet that will sign; it is never taken from the model. */
export function validateSend(input: SendInput, sender: string): Check<ValidSend> {
  const contract = paymentContract()
  if (!contract.ok) return contract
  if (!isAddress(sender)) return { ok: false, field: 'sender', reason: 'No valid wallet is connected.' }

  const recipientText = (input.recipient ?? '').trim()
  if (!isAddress(recipientText)) {
    return { ok: false, field: 'recipient', reason: 'The recipient must be a full Arc address starting with 0x (42 characters).' }
  }
  const recipient = getAddress(recipientText)
  const usdc = getUsdc(ARC_CHAIN_ID)?.address
  if (recipient.toLowerCase() === ZERO) return { ok: false, field: 'recipient', reason: 'The recipient cannot be the zero address.' }
  if (recipient.toLowerCase() === contract.value.toLowerCase()) return { ok: false, field: 'recipient', reason: 'The recipient cannot be the SocialPay contract itself.' }
  if (usdc && recipient.toLowerCase() === usdc.toLowerCase()) return { ok: false, field: 'recipient', reason: 'The recipient cannot be the USDC token contract.' }
  if (recipient.toLowerCase() === sender.toLowerCase()) return { ok: false, field: 'recipient', reason: 'You cannot send to your own wallet.' }

  const amount = parseSendAmount(input.amount ?? '')
  if (!amount.ok) return amount

  const memo = (input.memo ?? '').trim()
  if (memoBytes(memo) > MAX_MEMO_BYTES) {
    return { ok: false, field: 'memo', reason: `The note is too long: at most ${MAX_MEMO_BYTES} bytes.` }
  }

  return {
    ok: true,
    value: { recipient, amount: amount.value.amount, amountRaw: amount.value.raw, memo, contract: contract.value },
  }
}

/** Tip checks share the recipient and amount rules; the post id is capped by the contract. */
export function validatePostId(postId: string): Check<string> {
  const id = postId.trim()
  if (memoBytes(id) > MAX_POST_ID_BYTES) return { ok: false, field: 'memo', reason: `The post id is too long: at most ${MAX_POST_ID_BYTES} bytes.` }
  return { ok: true, value: id }
}

/** A message that looks like a private key must never be sent to the model or stored. */
export function looksLikeSecret(text: string): boolean {
  return /\b(0x)?[0-9a-fA-F]{64}\b/.test(text)
}
