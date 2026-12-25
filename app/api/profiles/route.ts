import { NextResponse } from 'next/server'
import {
  isTursoConfigured,
  ensureSocialSchema,
  listProfiles,
  ensureProfileRow,
} from '@/lib/turso'
import { jsonWithEtag } from '@/lib/etag'
import { badRequest, forbidden, limitWallet, namesAnotherWallet, readJson, sanePast, sessionOrDeny } from '@/lib/socialWrite'
import { BIO_MAX } from '@/lib/chatAuth'

export async function GET(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json(
      { configured: false, profiles: [], hint: 'Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to enable persistent profiles.' },
      { status: 200 },
    )
  }
  try {
    await ensureSocialSchema()
    const url = new URL(req.url)
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 500, 1), 1000)
    const profiles = await listProfiles(limit)
    return jsonWithEtag(req, { configured: true, profiles })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to list profiles' },
      { status: 500 },
    )
  }
}

/**
 * Makes sure the signed-in wallet has a profile row. It never changes an existing profile: name, bio, picture and
 * color change only through the signed edit at /api/profiles/me. Follower and following counts come from the
 * follows table; any count in the body is ignored, and so is any address other than the session's.
 */
export async function POST(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false, error: 'Turso not configured' }, { status: 503 })
  }
  const auth = sessionOrDeny(req)
  if ('deny' in auth) return auth.deny
  const me = auth.me
  const body = await readJson<{ address?: unknown; username?: unknown; bio?: unknown; avatarSeed?: unknown; createdAt?: unknown }>(req)
  if (!body) return badRequest('Invalid JSON')
  if (body.address === undefined || body.address === null || body.address === '') return badRequest('address required')
  if (namesAnotherWallet(body.address, me)) return forbidden()
  if (typeof body.username === 'string' && body.username.length > 64) return badRequest('username is too long')
  if (typeof body.bio === 'string' && body.bio.length > BIO_MAX) return badRequest(`Bio is limited to ${BIO_MAX} characters`)
  if (typeof body.avatarSeed === 'string' && body.avatarSeed.length > 64) return badRequest('avatarSeed is too long')
  const limited = limitWallet(me, 'profile')
  if (limited) return limited
  try {
    await ensureSocialSchema()
    await ensureProfileRow(me, sanePast(body.createdAt))
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to save profile' },
      { status: 500 },
    )
  }
}
