// SocialPay AI conversation history. Kept in this browser only, one history per wallet. The server stores
// nothing. A proposal that was waiting when the page was closed comes back as "expired", never as ready to sign.

import { isProposalExpired, type Proposal, type ProposalStatus } from './proposals'

const PREFIX = 'socialpay:ai-chat:v1:'
export const MAX_STORED_MESSAGES = 60

export interface ProposalEntry {
  proposal: Proposal
  status: ProposalStatus
  /** Transaction hash of the confirmed payment, once the chain confirmed it. */
  txHash?: string
  error?: string
}

export interface StoredMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  proposals?: ProposalEntry[]
}

type Area = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function area(): Area | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

const keyOf = (address: string) => PREFIX + address.toLowerCase()

export function loadHistory(address: string, store: Area | null = area(), now = Date.now()): StoredMessage[] {
  try {
    const raw = store?.getItem(keyOf(address))
    if (!raw) return []
    const list = JSON.parse(raw) as StoredMessage[]
    if (!Array.isArray(list)) return []
    return list
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && typeof m.id === 'string')
      .map((m) => ({
        ...m,
        proposals: m.proposals?.map((e) =>
          e.status === 'pending' && isProposalExpired(e.proposal, now) ? { ...e, status: 'expired' as const } : e,
        ),
      }))
  } catch {
    return []
  }
}

export function saveHistory(address: string, messages: StoredMessage[], store: Area | null = area()): void {
  try {
    store?.setItem(keyOf(address), JSON.stringify(messages.slice(-MAX_STORED_MESSAGES)))
  } catch {
    /* storage full or blocked: the chat still works for this visit */
  }
}

export function clearHistory(address: string, store: Area | null = area()): void {
  try { store?.removeItem(keyOf(address)) } catch { /* nothing to clear */ }
}
