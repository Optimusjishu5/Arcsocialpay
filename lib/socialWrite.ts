// Rules shared by the posts, comments and profiles write routes (server only).
// The wallet that writes always comes from the verified session, never from the request body.

import { NextResponse } from 'next/server'
import { isAddress } from 'viem'
import { requireSession } from '@/lib/session'
import { rateLimitWallet, tooManyRequests } from '@/server/guard'

export const POST_MAX = 500
export const COMMENT_MAX = 280
export const ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/

const noStore = { 'cache-control': 'no-store' }

export const unauthorized = () =>
  NextResponse.json({ error: 'Sign in with your wallet first' }, { status: 401, headers: noStore })
export const forbidden = () =>
  NextResponse.json({ error: 'You can only change your own content' }, { status: 403, headers: noStore })
export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400, headers: noStore })
export const notFound = (what: string) => NextResponse.json({ error: `${what} not found` }, { status: 404, headers: noStore })

/** Per-wallet limits for each kind of write, per minute. */
export const LIMITS = { post: 30, comment: 40, profile: 20, react: 120, remove: 30, tx: 120, txRead: 240 } as const

/** The signed-in wallet, or a ready 401 response. */
export function sessionOrDeny(req: Request): { me: string } | { deny: Response } {
  const me = requireSession(req)
  return me ? { me } : { deny: unauthorized() }
}

/** A ready 429 response when this wallet has used up its writes for the minute, otherwise null. */
export function limitWallet(me: string, bucket: keyof typeof LIMITS): Response | null {
  const r = rateLimitWallet(me, `social-${bucket}`, LIMITS[bucket])
  return r.ok ? null : tooManyRequests(r.retryAfter)
}

export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    const v = (await req.json()) as unknown
    return v && typeof v === 'object' ? (v as T) : null
  } catch {
    return null
  }
}

/** True when a body field names a different wallet than the session (an empty field is fine). */
export function namesAnotherWallet(field: unknown, me: string): boolean {
  if (field === undefined || field === null || field === '') return false
  return typeof field !== 'string' || !isAddress(field) || field.toLowerCase() !== me
}

/** The post or comment text, trimmed, or an error message when it is empty or too long. */
export function cleanText(value: unknown, max: number): { text: string } | { error: string } {
  if (typeof value !== 'string') return { error: 'content is required' }
  const text = value.trim()
  if (!text) return { error: 'content cannot be empty' }
  if (text.length > max) return { error: `content is limited to ${max} characters` }
  return { text }
}

/** A creation time from the browser, kept only when it is believable. Anything else becomes "now". */
export function sanePast(value: unknown, now = Date.now()): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= now + 5 * 60_000 ? Math.floor(value) : now
}
