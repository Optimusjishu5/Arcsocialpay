// Choosing a reaction: it shows at once, then the server copy follows.
import { appStore } from '../store/appStore'
import { authedFetch, readSession } from './chatSession'
import type { Message } from '../types/index'

export interface ReactArgs {
  conversationId: string
  message: Message
  wallet: string
  /** The emoji to set. Choosing the one already set removes it. */
  emoji: string
}

/** Reaction this wallet currently has on a message, or null. */
export function myReaction(msg: Message, wallet: string): string | null {
  const me = wallet.toLowerCase()
  for (const [emoji, list] of Object.entries(msg.reactions ?? {})) {
    if (list.some((a) => a.toLowerCase() === me)) return emoji
  }
  return null
}

export async function reactTo({ conversationId, message, wallet, emoji }: ReactArgs): Promise<void> {
  const previous = myReaction(message, wallet)
  const next = previous === emoji ? null : emoji
  appStore.reactToMessage(conversationId, message.id, wallet, next)
  const session = readSession(wallet)
  // Without a server sign-in the reaction stays on this device, like the rest of the chat.
  if (!session) return
  try {
    const res = await authedFetch(session, '/api/messages/react', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messageId: message.id, emoji: next }),
    })
    // 503 means the chat is kept on this device only; anything else that failed is undone.
    if (!res.ok && res.status !== 503 && res.status !== 401) {
      appStore.reactToMessage(conversationId, message.id, wallet, previous)
    }
  } catch {
    appStore.reactToMessage(conversationId, message.id, wallet, previous)
  }
  // The hold on this message expires by itself a few seconds later, after any refresh that was already in flight.
}
