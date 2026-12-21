/**
 * KyberSwap Aggregator (server only). Browsers call /api/kyber, which adds the API key and the client id,
 * and returns only what the app needs. The key is read from KYBERSWAP_API_KEY and never reaches client code.
 * Docs: https://docs.kyberswap.com/developer-guide/start-here/rate-limits-and-client-id
 */
import { isAddress } from 'viem'

/** KyberSwap's MetaAggregationRouterV2 on Arc. Any route or transaction that points anywhere else is refused. */
export const KYBER_ROUTER = '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5'
/** API gateway: used when a key is set. It has better performance and higher limits. */
const GATEWAY_BASE = 'https://api.kyberswap.com/swap/arc'
/** Public base, rate limited. Used only while no key is set, so swaps keep working until it is added. */
const PUBLIC_BASE = 'https://aggregator-api.kyberswap.com/arc'
export const KYBER_CLIENT_ID = 'SocialPay'
const SOURCE = 'SocialPay'
const TIMEOUT_MS = 12_000
const MAX_IN_FLIGHT = 8
const MAX_ROUTE_BYTES = 64_000

export const kyberKey = (): string | null => process.env.KYBERSWAP_API_KEY?.trim() || null
export const kyberMode = (): 'gateway' | 'public' => (kyberKey() ? 'gateway' : 'public')
const base = () => (kyberKey() ? GATEWAY_BASE : PUBLIC_BASE)

export class KyberError extends Error {
  constructor(public status: number, public code: string, message: string, public retryAfter?: number) { super(message) }
}

export interface KyberRoutesRequest { action: 'routes'; tokenIn: string; tokenOut: string; amountIn: string }
export interface KyberBuildRequest { action: 'build'; routeSummary: Record<string, unknown>; sender: string; recipient: string; slippageBps: number; deadline: number }
export type KyberRequest = KyberRoutesRequest | KyberBuildRequest

/** Checks the body from the browser. Returns the clean request, or throws a 400. */
export function parseKyberRequest(body: unknown, now = Date.now()): KyberRequest {
  const b = (body ?? {}) as Record<string, unknown>
  const fail = (m: string): never => { throw new KyberError(400, 'INVALID_REQUEST', m) }
  if (b.action === 'routes') {
    for (const f of ['tokenIn', 'tokenOut'] as const) if (typeof b[f] !== 'string' || !isAddress(b[f])) fail(`${f} must be an address`)
    if (typeof b.amountIn !== 'string' || !/^[1-9]\d{0,38}$/.test(b.amountIn)) fail('amountIn must be a whole number string')
    if ((b.tokenIn as string).toLowerCase() === (b.tokenOut as string).toLowerCase()) fail('Choose two different tokens')
    return { action: 'routes', tokenIn: b.tokenIn as string, tokenOut: b.tokenOut as string, amountIn: b.amountIn as string }
  }
  if (b.action === 'build') {
    const rs = b.routeSummary as Record<string, unknown> | undefined
    if (!rs || typeof rs !== 'object' || Array.isArray(rs)) fail('routeSummary is required')
    if (JSON.stringify(rs).length > MAX_ROUTE_BYTES) fail('routeSummary is too large')
    for (const f of ['sender', 'recipient'] as const) if (typeof b[f] !== 'string' || !isAddress(b[f])) fail(`${f} must be an address`)
    const slip = b.slippageBps === undefined ? 50 : Number(b.slippageBps)
    if (!Number.isInteger(slip) || slip < 1 || slip > 2000) fail('slippageBps must be between 1 and 2000')
    const deadline = Number(b.deadline)
    const nowS = Math.floor(now / 1000)
    if (!Number.isInteger(deadline) || deadline <= nowS || deadline > nowS + 3600) fail('deadline must be within the next hour')
    return { action: 'build', routeSummary: rs as Record<string, unknown>, sender: b.sender as string, recipient: b.recipient as string, slippageBps: slip, deadline }
  }
  return fail('action must be routes or build')
}

// ── Limits ─────────────────────────────────────────────────────────────────

let inFlight = 0
const perVisitor = new Map<string, { start: number; n: number }>()
/** One browser cannot use up the shared limits. */
export function kyberVisitorAllowed(id: string, limit = 90, now = Date.now()): boolean {
  const v = perVisitor.get(id)
  if (!v || now - v.start >= 60_000) {
    perVisitor.set(id, { start: now, n: 1 })
    if (perVisitor.size > 5000) for (const [k, x] of perVisitor) if (now - x.start >= 60_000) perVisitor.delete(k)
    return true
  }
  v.n++
  return v.n <= limit
}
export function resetKyberState(): void { inFlight = 0; perVisitor.clear() }

// ── Calls ──────────────────────────────────────────────────────────────────

interface Envelope { code?: number; message?: string; data?: Record<string, unknown> }

function headers(json: boolean): Record<string, string> {
  const h: Record<string, string> = { 'x-client-id': KYBER_CLIENT_ID, accept: 'application/json' }
  const key = kyberKey()
  if (key) h['X-Api-Key'] = key
  if (json) h['content-type'] = 'application/json'
  return h
}

async function send(url: string, init: RequestInit, fetchImpl: typeof fetch): Promise<Envelope> {
  if (inFlight >= MAX_IN_FLIGHT) throw new KyberError(429, 'BUSY', 'KyberSwap is busy right now. Try again in a moment.', 2)
  inFlight++
  try {
    const res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
    const json = (await res.json().catch(() => ({}))) as Envelope
    if (res.status === 429) throw new KyberError(429, 'RATE_LIMITED', 'KyberSwap is busy right now. Try again in a moment.', Number(res.headers.get('retry-after')) || 5)
    // A bad or revoked key is the site owner's problem, not the visitor's: say so plainly and without detail.
    if (res.status === 401 || res.status === 403) throw new KyberError(503, 'NOT_CONFIGURED', 'KyberSwap is not available right now.')
    if (!res.ok || (json.code !== undefined && json.code !== 0)) {
      const msg = String(json.message ?? '')
      if (/route|pool|liquidity|not found|eligible/i.test(msg)) throw new KyberError(422, 'NO_ROUTE', 'KyberSwap found no route for this pair and amount.')
      throw new KyberError(res.ok ? 422 : res.status, 'ERROR', msg || 'KyberSwap could not price this swap.')
    }
    return json
  } catch (e) {
    if (e instanceof KyberError) throw e
    if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) throw new KyberError(504, 'TIMEOUT', 'KyberSwap took too long to answer.')
    throw new KyberError(502, 'UNAVAILABLE', 'KyberSwap could not be reached.')
  } finally {
    inFlight--
  }
}

const same = (a: unknown, b: string) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase()

export async function callKyber(req: KyberRequest, fetchImpl: typeof fetch = fetch): Promise<Record<string, unknown>> {
  if (req.action === 'routes') {
    const qs = new URLSearchParams({ tokenIn: req.tokenIn, tokenOut: req.tokenOut, amountIn: req.amountIn, gasInclude: 'true' })
    const out = await send(`${base()}/api/v1/routes?${qs}`, { method: 'GET', headers: headers(false) }, fetchImpl)
    const d = out.data ?? {}
    if (!d.routeSummary || typeof d.routeSummary !== 'object') throw new KyberError(422, 'NO_ROUTE', 'KyberSwap found no route for this pair and amount.')
    if (!same(d.routerAddress, KYBER_ROUTER)) throw new KyberError(502, 'BAD_ROUTER', 'KyberSwap returned an unexpected router. Swap cancelled for your safety.')
    // routeSummary goes back exactly as received: the build call needs it unmodified.
    return { routeSummary: d.routeSummary, routerAddress: d.routerAddress }
  }
  const body = {
    routeSummary: req.routeSummary, sender: req.sender, recipient: req.recipient,
    slippageTolerance: req.slippageBps, deadline: req.deadline, source: SOURCE,
  }
  const out = await send(`${base()}/api/v1/route/build`, { method: 'POST', headers: headers(true), body: JSON.stringify(body) }, fetchImpl)
  const d = out.data ?? {}
  if (typeof d.data !== 'string' || !/^0x[0-9a-fA-F]+$/.test(d.data)) throw new KyberError(502, 'BAD_TRANSACTION', 'KyberSwap could not build this swap.')
  if (!same(d.routerAddress, KYBER_ROUTER)) throw new KyberError(502, 'BAD_ROUTER', 'KyberSwap returned an unexpected router. Swap cancelled for your safety.')
  return { amountOut: d.amountOut, data: d.data, routerAddress: d.routerAddress, transactionValue: d.transactionValue ?? '0', gasUsd: d.gasUsd }
}
