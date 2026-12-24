// Reads and limits what the browser sends to /api/ai. Pure, so it can be tested without a server.

import { looksLikeSecret } from '@/lib/ai/validate'
import type { ChatTurn } from './agent'

export const MAX_TURNS = 20
export const MAX_CHARS = 2000

export type ParsedChat =
  | { ok: true; turns: ChatTurn[] }
  | { ok: false; status: 400; code: 'bad_request' | 'secret_detected'; message: string }

export function parseChatBody(body: unknown): ParsedChat {
  const raw = (body as { messages?: unknown } | null)?.messages
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ok: false, status: 400, code: 'bad_request', message: 'Send at least one message.' }
  }
  const turns: ChatTurn[] = []
  for (const m of raw.slice(-MAX_TURNS)) {
    const role = (m as { role?: unknown })?.role
    const content = (m as { content?: unknown })?.content
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') {
      return { ok: false, status: 400, code: 'bad_request', message: 'Each message needs a role and text.' }
    }
    if (content.length > MAX_CHARS) {
      return { ok: false, status: 400, code: 'bad_request', message: `Messages can be at most ${MAX_CHARS} characters.` }
    }
    if (looksLikeSecret(content)) {
      return { ok: false, status: 400, code: 'secret_detected', message: 'That looks like a private key. Never share it. Remove it and try again.' }
    }
    if (content.trim()) turns.push({ role, content })
  }
  if (turns.length === 0 || turns[turns.length - 1].role !== 'user') {
    return { ok: false, status: 400, code: 'bad_request', message: 'The last message must be from you.' }
  }
  return { ok: true, turns }
}
