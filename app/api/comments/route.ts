import { NextResponse } from 'next/server'
import {
  isTursoConfigured,
  ensureSocialSchema,
  listComments,
  getComment,
  getPost,
  createComment,
  updateCommentContent,
} from '@/lib/turso'
import { jsonWithEtag } from '@/lib/etag'
import {
  COMMENT_MAX,
  ID_PATTERN,
  badRequest,
  cleanText,
  forbidden,
  limitWallet,
  namesAnotherWallet,
  notFound,
  readJson,
  sanePast,
  sessionOrDeny,
} from '@/lib/socialWrite'

export async function GET(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json(
      { configured: false, comments: [], hint: 'Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to enable persistent comments.' },
      { status: 200 },
    )
  }
  try {
    await ensureSocialSchema()
    const url = new URL(req.url)
    const postId = (url.searchParams.get('postId') ?? '').trim() || undefined
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 500, 1), 1000)
    const comments = await listComments(limit, postId)
    return jsonWithEtag(req, { configured: true, comments })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to list comments' },
      { status: 500 },
    )
  }
}

/** Adds a comment, or edits the text of one you wrote. The author is always the signed-in wallet. */
export async function POST(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false, error: 'Turso not configured' }, { status: 503 })
  }
  const auth = sessionOrDeny(req)
  if ('deny' in auth) return auth.deny
  const me = auth.me
  const body = await readJson<{ id?: unknown; postId?: unknown; authorAddress?: unknown; content?: unknown; createdAt?: unknown }>(req)
  if (!body) return badRequest('Invalid JSON')
  if (namesAnotherWallet(body.authorAddress, me)) return forbidden()
  const limited = limitWallet(me, 'comment')
  if (limited) return limited
  const text = cleanText(body.content, COMMENT_MAX)
  if ('error' in text) return badRequest(text.error)
  if (typeof body.postId !== 'string' || !ID_PATTERN.test(body.postId)) return badRequest('postId is required')
  const id = body.id === undefined ? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` : typeof body.id === 'string' && ID_PATTERN.test(body.id) ? body.id : null
  if (!id) return badRequest('id is not valid')

  try {
    await ensureSocialSchema()
    const owned = async (): Promise<Response | null> => {
      const existing = await getComment(id)
      if (!existing) return null
      if (existing.authorAddress.toLowerCase() !== me) return forbidden()
      await updateCommentContent(id, text.text)
      return NextResponse.json({ ok: true, id })
    }
    // An id that already exists belongs to whoever wrote it.
    const reused = await owned()
    if (reused) return reused
    if (!(await getPost(body.postId))) return notFound('Post')
    const created = await createComment({ id, postId: body.postId, authorAddress: me, content: text.text, createdAt: sanePast(body.createdAt) })
    if (!created) return (await owned()) ?? NextResponse.json({ error: 'Failed to save comment' }, { status: 500 })
    return NextResponse.json({ ok: true, id })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to save comment' },
      { status: 500 },
    )
  }
}
