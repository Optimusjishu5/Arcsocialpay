// The reactions a message can have. One list, used by the screen and checked again by the server.
export const ALLOWED_REACTIONS = ['👍', '❤️', '🙏', '😂', '🔥', '✅'] as const
export type Reaction = (typeof ALLOWED_REACTIONS)[number]

export function isAllowedReaction(v: unknown): v is Reaction {
  return typeof v === 'string' && (ALLOWED_REACTIONS as readonly string[]).includes(v)
}

/** Reactions as stored on a message: emoji to the wallets (lowercase) that chose it. */
export type ReactionMap = Record<string, string[]>

/**
 * Set or clear one wallet's reaction. Each wallet has at most one reaction per message,
 * so choosing a new one replaces the old, and `null` removes it.
 */
export function applyReaction(map: ReactionMap | undefined, wallet: string, emoji: string | null): ReactionMap {
  const me = wallet.toLowerCase()
  const next: ReactionMap = {}
  for (const [e, list] of Object.entries(map ?? {})) {
    const rest = list.filter((a) => a.toLowerCase() !== me)
    if (rest.length) next[e] = rest
  }
  if (emoji) next[emoji] = [...(next[emoji] ?? []), me]
  return next
}
