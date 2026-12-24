// Browser side of the call to /api/ai. The session token is the one from the existing wallet sign-in.

import { authedFetch, type ChatSession } from '@/lib/chatSession'
import type { Proposal } from './proposals'

export interface AiReply { reply: string; proposals: Proposal[] }

export class AiError extends Error {
  constructor(readonly code: string, message: string, readonly retryAfter?: number) {
    super(message)
  }
}

export async function askAi(session: ChatSession, messages: { role: 'user' | 'assistant'; content: string }[]): Promise<AiReply> {
  let res: Response
  try {
    res = await authedFetch(session, '/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: messages.slice(-20) }),
    })
  } catch {
    throw new AiError('offline', 'Could not reach SocialPay AI. Check your connection and try again.')
  }
  const body = (await res.json().catch(() => ({}))) as {
    reply?: string
    proposals?: Proposal[]
    error?: { code?: string; message?: string }
  }
  if (!res.ok) {
    const code = res.status === 401 ? 'unauthorized' : (body.error?.code ?? 'error')
    throw new AiError(code, body.error?.message ?? 'SocialPay AI could not answer.', Number(res.headers.get('retry-after')) || undefined)
  }
  return { reply: typeof body.reply === 'string' ? body.reply : '', proposals: Array.isArray(body.proposals) ? body.proposals : [] }
}

/** Whether SocialPay AI is switched on for this app (key set and sign-in available on the server). */
export async function aiAvailable(): Promise<boolean> {
  try {
    const res = await fetch('/api/ai')
    if (!res.ok) return false
    return !!((await res.json()) as { available?: boolean }).available
  } catch {
    return false
  }
}
