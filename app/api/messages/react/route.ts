import { NextResponse } from 'next/server'
import { isTursoConfigured, ensureChatSchema, setReaction } from '@/lib/turso'
import { requireSession } from '@/lib/session'
import { isAllowedReaction } from '../../../../lib/reactions'
import { rateLimit, tooManyRequests } from '@/server/guard'

const noStore = { 'cache-control': 'no-store' }

/** Set or clear the signed-in wallet's reaction on a message. `emoji: null` removes it. */
export async function POST(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false, error: 'Turso not configured' }, { status: 503, headers: noStore })
  }
  const me = requireSession(req)
  if (!me) return NextResponse.json({ error: 'Sign in with your wallet to use chat' }, { status: 401, headers: noStore })
  const rl = rateLimit(req, 'message-react', 60, 60_000)
  if (!rl.ok) return tooManyRequests(rl.retryAfter)
  try {
    const body = (await req.json()) as { messageId?: unknown; emoji?: unknown }
    const messageId = typeof body?.messageId === 'string' ? body.messageId : ''
    if (!messageId || messageId.length > 100) {
      return NextResponse.json({ error: 'messageId is required' }, { status: 400, headers: noStore })
    }
    const emoji = body.emoji === null ? null : body.emoji
    if (emoji !== null && !isAllowedReaction(emoji)) {
      return NextResponse.json({ error: 'That reaction is not allowed' }, { status: 400, headers: noStore })
    }
    await ensureChatSchema()
    // A message in a conversation the caller is not part of looks exactly like one that does not exist.
    if (!(await setReaction(messageId, me, emoji))) {
      return NextResponse.json({ error: 'Not found' }, { status: 404, headers: noStore })
    }
    return NextResponse.json({ ok: true }, { headers: noStore })
  } catch {
    return NextResponse.json({ error: 'Failed to save the reaction' }, { status: 500, headers: noStore })
  }
}
