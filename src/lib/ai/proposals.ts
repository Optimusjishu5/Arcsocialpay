// What the assistant hands to the browser: a proposal. It is only a description of a payment. Nothing here
// sends money. The browser checks it again, shows a preview card, and the user's own wallet signs it.

import { ARC_CHAIN_ID } from '@/chains'
import { validateSend, type Check, type SendInput } from './validate'

export const PROPOSAL_TTL_MS = 10 * 60_000

export interface SendProposal {
  id: string
  kind: 'send'
  createdAt: number
  recipient: `0x${string}`
  /** Plain decimal USDC, for display and for the contract call. */
  amount: string
  /** Exact amount in 6-decimal units, as a decimal string (JSON cannot carry a bigint). */
  amountRaw: string
  memo: string
  token: 'USDC'
  chain: 'Arc Mainnet'
  chainId: number
  /** The ArcSocialPay contract the payment goes through. */
  contract: `0x${string}`
  feeNote: string
  gasNote: string
}

export type Proposal = SendProposal

export type ProposalStatus = 'pending' | 'confirmed' | 'cancelled' | 'failed' | 'expired'

export function newProposalId(): string {
  return globalThis.crypto.randomUUID()
}

export function buildSendProposal(input: SendInput, sender: string, now = Date.now()): Check<SendProposal> {
  const v = validateSend(input, sender)
  if (!v.ok) return v
  return {
    ok: true,
    value: {
      id: newProposalId(),
      kind: 'send',
      createdAt: now,
      recipient: v.value.recipient,
      amount: v.value.amount,
      amountRaw: v.value.amountRaw.toString(),
      memo: v.value.memo,
      token: 'USDC',
      chain: 'Arc Mainnet',
      chainId: ARC_CHAIN_ID,
      contract: v.value.contract,
      feeNote: 'No SocialPay fee. The contract forwards the full amount to the recipient.',
      gasNote: 'Network gas is paid in USDC from your wallet. Your first payment may also ask you to approve USDC for the contract.',
    },
  }
}

export function isProposalExpired(p: Pick<SendProposal, 'createdAt'>, now = Date.now()): boolean {
  return now - p.createdAt > PROPOSAL_TTL_MS
}

/**
 * The browser never trusts a proposal because the server sent it. It rebuilds it from the user-facing fields
 * and refuses it if anything differs (amount, recipient, contract, chain).
 */
export function revalidateProposal(raw: unknown, sender: string): Check<SendProposal> {
  const bad = (reason: string): Check<SendProposal> => ({ ok: false, field: 'contract', reason })
  if (!raw || typeof raw !== 'object') return bad('This proposal is not valid.')
  const p = raw as Partial<SendProposal>
  if (p.kind !== 'send' || typeof p.id !== 'string' || typeof p.createdAt !== 'number') return bad('This proposal is not valid.')
  const rebuilt = buildSendProposal({ recipient: p.recipient, amount: p.amount, memo: p.memo }, sender, p.createdAt)
  if (!rebuilt.ok) return rebuilt
  const r = rebuilt.value
  if (p.amountRaw !== r.amountRaw || p.contract?.toLowerCase() !== r.contract.toLowerCase() || p.chainId !== r.chainId || p.token !== 'USDC') {
    return bad('This proposal does not match its own details, so it was not shown.')
  }
  return { ok: true, value: { ...r, id: p.id } }
}
