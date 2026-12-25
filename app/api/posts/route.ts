import { NextResponse } from 'next/server'
import {
  isTursoConfigured,
  ensureSocialSchema,
  listPosts,
  getPost,
  createPost,
  updatePostContent,
  deletePostOwnedBy,
} from '@/lib/turso'
import { jsonWithEtag } from '@/lib/etag'
import {
  ID_PATTERN,
  POST_MAX,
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
      { configured: false, posts: [], hint: 'Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to enable persistent feed.' },
      { status: 200 },
    )
  }
  try {
    await ensureSocialSchema()
    const url = new URL(req.url)
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 200, 1), 500)
    const posts = await listPosts(limit)
    return jsonWithEtag(req, { configured: true, posts })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to list posts' },
      { status: 500 },
    )
  }
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/**
 * Creates a post, or edits the text of one you wrote. The author is always the signed-in wallet.
 * Likes, reposts and counts in the body are ignored: they change only through /api/posts/react.
 */
export async function POST(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false, error: 'Turso not configured' }, { status: 503 })
  }
  const auth = sessionOrDeny(req)
  if ('deny' in auth) return auth.deny
  const me = auth.me
  const body = await readJson<{ id?: unknown; authorAddress?: unknown; content?: unknown; createdAt?: unknown; repostOf?: unknown }>(req)
  if (!body) return badRequest('Invalid JSON')
  if (namesAnotherWallet(body.authorAddress, me)) return forbidden()
  const limited = limitWallet(me, 'post')
  if (limited) return limited
  const text = cleanText(body.content, POST_MAX)
  if ('error' in text) return badRequest(text.error)
  const id = body.id === undefined ? newId() : typeof body.id === 'string' && ID_PATTERN.test(body.id) ? body.id : null
  if (!id) return badRequest('id is not valid')

  try {
    await ensureSocialSchema()
    const owned = async (): Promise<Response | null> => {
      const existing = await getPost(id)
      if (!existing) return null
      if (existing.authorAddress.toLowerCase() !== me) return forbidden()
      await updatePostContent(id, text.text)
      return NextResponse.json({ ok: true, id })
    }
    // An id that already exists belongs to whoever wrote it, so reusing it cannot overwrite someone else's post.
    const reused = await owned()
    if (reused) return reused

    let repostOf: string | undefined
    if (body.repostOf !== undefined && body.repostOf !== null && body.repostOf !== '') {
      if (typeof body.repostOf !== 'string' || !ID_PATTERN.test(body.repostOf) || !(await getPost(body.repostOf))) {
        return badRequest('The post you are reposting was not found')
      }
      repostOf = body.repostOf
    }
    const created = await createPost({ id, authorAddress: me, content: text.text, createdAt: sanePast(body.createdAt), repostOf })
    if (!created) {
      // Someone saved the same id a moment ago: apply the owner rule to that post.
      return (await owned()) ?? NextResponse.json({ error: 'Failed to save post' }, { status: 500 })
    }
    return NextResponse.json({ ok: true, id })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to save post' },
      { status: 500 },
    )
  }
}

/** Deletes a post (and its comments). Only the wallet that wrote it can. */
export async function DELETE(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false }, { status: 503 })
  }
  const auth = sessionOrDeny(req)
  if ('deny' in auth) return auth.deny
  const me = auth.me
  const limited = limitWallet(me, 'remove')
  if (limited) return limited
  const id = (new URL(req.url).searchParams.get('id') ?? '').trim()
  if (!id || !ID_PATTERN.test(id)) return badRequest('id query param required')
  try {
    await ensureSocialSchema()
    const existing = await getPost(id)
    if (!existing) return notFound('Post')
    if (existing.authorAddress.toLowerCase() !== me) return forbidden()
    await deletePostOwnedBy(id, me)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to delete post' },
      { status: 500 },
    )
  }
}
