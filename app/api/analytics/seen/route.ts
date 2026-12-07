import { NextResponse } from 'next/server'
import { isTursoConfigured, recordConnect } from '@/lib/analytics'
import { requireSession } from '@/lib/session'
import { rateLimit, tooManyRequests } from '@/server/guard'

/** A signed-in wallet opened SocialPay. Counted as a connect at most once every 6 hours per wallet. */
export async function POST(req: Request) {
  if (!isTursoConfigured()) return NextResponse.json({ configured: false }, { status: 503, headers: { 'cache-control': 'no-store' } })
  const me = requireSession(req)
  if (!me) return NextResponse.json({ error: 'Sign in with your wallet first' }, { status: 401, headers: { 'cache-control': 'no-store' } })
  const limited = rateLimit(req, 'analytics-seen', 30)
  if (!limited.ok) return tooManyRequests(limited.retryAfter)
  await recordConnect(me)
  return NextResponse.json({ ok: true }, { headers: { 'cache-control': 'no-store' } })
}
