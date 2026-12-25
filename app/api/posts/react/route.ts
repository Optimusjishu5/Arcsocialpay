import { NextResponse } from 'next/server'
import { ensureSocialSchema, isTursoConfigured, setPostReaction } from '@/lib/turso'
import { ID_PATTERN, badRequest, limitWallet, notFound, readJson, sessionOrDeny } from '@/lib/socialWrite'

/**
 * The signed-in wallet likes or reposts a post (on: true) or takes it back (on: false). It only ever changes that
 * wallet's own like or repost, on any post. Counts are worked out here from the lists, never accepted from a browser.
 */
export async function POST(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false, error: 'Turso not configured' }, { status: 503 })
  }
  const auth = sessionOrDeny(req)
  if ('deny' in auth) return auth.deny
  const me = auth.me
  const body = await readJson<{ postId?: unknown; kind?: unknown; on?: unknown }>(req)
  if (!body) return badRequest('Invalid JSON')
  if (typeof body.postId !== 'string' || !ID_PATTERN.test(body.postId)) return badRequest('postId is required')
  if (body.kind !== 'like' && body.kind !== 'repost') return badRequest('kind must be like or repost')
  if (typeof body.on !== 'boolean') return badRequest('on must be true or false')
  const limited = limitWallet(me, 'react')
  if (limited) return limited
  try {
    await ensureSocialSchema()
    const next = await setPostReaction(body.postId, me, body.kind, body.on)
    if (!next) return notFound('Post')
    return NextResponse.json({
      ok: true,
      likeCount: next.likes.length,
      repostCount: next.reposts.length,
      liked: next.likes.includes(me),
      reposted: next.reposts.includes(me),
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed to save' }, { status: 500 })
  }
}
