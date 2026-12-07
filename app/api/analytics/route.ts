import { NextResponse } from 'next/server'
import { isTursoConfigured, getReport } from '@/lib/analytics'
import { isRange } from '@/lib/analyticsRange'
import { rateLimit, tooManyRequests } from '@/server/guard'

/**
 * SocialPay's own totals and chart points. Public and aggregate only: no wallet address is ever in the answer.
 * The result is reused for 5 minutes (here, at the edge and in the browser); `refresh=1` asks for a new one,
 * at most once every 30 seconds.
 */
export async function GET(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false }, { headers: { 'cache-control': 'no-store' } })
  }
  const url = new URL(req.url)
  const range = url.searchParams.get('range') ?? '7d'
  if (!isRange(range)) return NextResponse.json({ error: 'range must be 24h, 7d, 30d or all' }, { status: 400 })
  const refresh = url.searchParams.get('refresh') === '1'
  const limited = rateLimit(req, refresh ? 'analytics-refresh' : 'analytics', refresh ? 6 : 60)
  if (!limited.ok) return tooManyRequests(limited.retryAfter)
  try {
    const report = await getReport(range, { refresh })
    return NextResponse.json(report, {
      headers: { 'cache-control': refresh ? 'no-store' : 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' },
    })
  } catch {
    return NextResponse.json({ error: 'Could not build the analytics right now' }, { status: 500, headers: { 'cache-control': 'no-store' } })
  }
}
