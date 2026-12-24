import { NextResponse } from 'next/server'
import { requireSession, sessionsAvailable } from '@/lib/session'
import { rateLimit, rateLimitWallet, tooManyRequests } from '@/server/guard'
import { aiConfigured, runAgent } from '@/server/ai/agent'
import { parseChatBody } from '@/server/ai/request'
import { classifyAiError } from '@/server/ai/errors'
import type { AiContext } from '@/server/ai/tools'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const noStore = { 'cache-control': 'no-store' }

/** Whether SocialPay AI is switched on here. Never says anything about the key itself. */
export function GET() {
  return NextResponse.json({ available: aiConfigured() && sessionsAvailable() }, { headers: noStore })
}

/**
 * One chat turn. Only a signed-in wallet may call it. The wallet comes from the verified session, never from
 * the request. The reply holds text plus proposals; a proposal is a preview only, the user signs in their wallet.
 */
export async function POST(req: Request) {
  const address = requireSession(req)
  if (!address) {
    return NextResponse.json({ error: { code: 'unauthorized', message: 'Sign in with your wallet to use SocialPay AI.' } }, { status: 401, headers: noStore })
  }
  if (!aiConfigured()) {
    return NextResponse.json({ error: { code: 'not_configured', message: 'SocialPay AI is not switched on for this app yet.' } }, { status: 503, headers: noStore })
  }

  const ip = rateLimit(req, 'ai-ip', 60, 60_000)
  if (!ip.ok) return tooManyRequests(ip.retryAfter)
  const minute = rateLimitWallet(address, 'ai-min', 10, 60_000)
  if (!minute.ok) return tooManyRequests(minute.retryAfter)
  const hour = rateLimitWallet(address, 'ai-hour', 120, 3_600_000)
  if (!hour.ok) return tooManyRequests(hour.retryAfter)

  const parsed = parseChatBody(await req.json().catch(() => null))
  if (!parsed.ok) {
    return NextResponse.json({ error: { code: parsed.code, message: parsed.message } }, { status: parsed.status, headers: noStore })
  }

  const ctx: AiContext = { address: address as `0x${string}`, proposals: [] }
  try {
    const reply = await runAgent(parsed.turns, ctx)
    return NextResponse.json({ reply, proposals: ctx.proposals }, { headers: noStore })
  } catch (e) {
    // Log the status and code only. Provider messages can echo request details.
    const failure = classifyAiError(e)
    console.error(`[ai] run failed: ${failure.log}`)
    return NextResponse.json({ error: { code: failure.code, message: failure.message } }, { status: failure.status, headers: noStore })
  }
}
