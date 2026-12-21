import { NextResponse } from 'next/server'
import { KyberError, callKyber, kyberMode, kyberVisitorAllowed, parseKyberRequest } from '@/lib/kyber'

const noStore = { 'cache-control': 'no-store' }

/** Tells which KyberSwap endpoint is used here. It never says anything about the key itself. */
export function GET() {
  return NextResponse.json({ mode: kyberMode() }, { headers: noStore })
}

/** Price (routes) or build a swap through KyberSwap. The API key stays on the server. */
export async function POST(req: Request) {
  try {
    const parsed = parseKyberRequest(await req.json().catch(() => null))
    const visitor = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
    if (!kyberVisitorAllowed(visitor)) throw new KyberError(429, 'RATE_LIMITED', 'Too many price requests. Wait a moment and try again.', 10)
    return NextResponse.json(await callKyber(parsed), { headers: noStore })
  } catch (e) {
    if (e instanceof KyberError) {
      return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status, headers: { ...noStore, ...(e.retryAfter ? { 'retry-after': String(e.retryAfter) } : {}) } })
    }
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Something went wrong.' } }, { status: 500, headers: noStore })
  }
}
