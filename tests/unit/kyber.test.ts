// @ts-nocheck
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { KYBER_CLIENT_ID, KYBER_ROUTER, KyberError, callKyber, kyberMode, kyberVisitorAllowed, parseKyberRequest, resetKyberState } from '../../lib/kyber'

const USDC = '0x3600000000000000000000000000000000000000'
const EURC = '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1'
const USER = '0x00000000000000000000000000000000000000aa'
const KEY = 'test-key-not-real'
const routeSummary = { tokenIn: USDC, amountIn: '1000000', tokenOut: EURC, amountOut: '936000', gas: '210000', route: [[{ exchange: 'uniswap-v3' }]], routeID: 'r1', checksum: '123', timestamp: '1', extraFee: { feeAmount: '0' } }
const nowS = () => Math.floor(Date.now() / 1000)

type Call = { url: string; init: RequestInit }
function fakeFetch(reply: (c: Call) => { status?: number; body: unknown; headers?: Record<string, string> }, calls: Call[] = []) {
  const f = (url: string, init: RequestInit) => {
    const c = { url: String(url), init }
    calls.push(c)
    const r = reply(c)
    return Promise.resolve(new Response(JSON.stringify(r.body), { status: r.status ?? 200, headers: r.headers }))
  }
  return { f: f as unknown as typeof fetch, calls }
}

beforeEach(() => { resetKyberState(); delete process.env.KYBERSWAP_API_KEY })
afterEach(() => { delete process.env.KYBERSWAP_API_KEY })

describe('request checks', () => {
  test('routes needs two different valid addresses and a whole amount', () => {
    expect(parseKyberRequest({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1000000' })).toMatchObject({ action: 'routes' })
    expect(() => parseKyberRequest({ action: 'routes', tokenIn: USDC, tokenOut: USDC, amountIn: '1' })).toThrow()
    expect(() => parseKyberRequest({ action: 'routes', tokenIn: 'nope', tokenOut: EURC, amountIn: '1' })).toThrow()
    expect(() => parseKyberRequest({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1.5' })).toThrow()
    expect(() => parseKyberRequest({ action: 'x' })).toThrow()
  })
  test('build needs a route, valid addresses, sane slippage and a near deadline', () => {
    const ok = { action: 'build', routeSummary, sender: USER, recipient: USER, slippageBps: 50, deadline: nowS() + 600 }
    expect(parseKyberRequest(ok)).toMatchObject({ slippageBps: 50 })
    expect(() => parseKyberRequest({ ...ok, routeSummary: undefined })).toThrow()
    expect(() => parseKyberRequest({ ...ok, slippageBps: 5000 })).toThrow()
    expect(() => parseKyberRequest({ ...ok, deadline: nowS() - 5 })).toThrow()
    expect(() => parseKyberRequest({ ...ok, deadline: nowS() + 99999 })).toThrow()
    expect(() => parseKyberRequest({ ...ok, sender: '0x1' })).toThrow()
  })
})

describe('which KyberSwap endpoint is used', () => {
  test('with a key it uses the gateway, sends X-Api-Key and x-client-id: SocialPay', async () => {
    process.env.KYBERSWAP_API_KEY = KEY
    expect(kyberMode()).toBe('gateway')
    const { f, calls } = fakeFetch(() => ({ body: { code: 0, data: { routeSummary, routerAddress: KYBER_ROUTER } } }))
    await callKyber({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1000000' }, f)
    expect(calls[0].url.startsWith('https://api.kyberswap.com/swap/arc/api/v1/routes?')).toBe(true)
    const h = calls[0].init.headers as Record<string, string>
    expect(h['X-Api-Key']).toBe(KEY)
    expect(h['x-client-id']).toBe('SocialPay')
    expect(KYBER_CLIENT_ID).toBe('SocialPay')
  })
  test('without a key it falls back to the public endpoint with only x-client-id', async () => {
    expect(kyberMode()).toBe('public')
    const { f, calls } = fakeFetch(() => ({ body: { code: 0, data: { routeSummary, routerAddress: KYBER_ROUTER } } }))
    await callKyber({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1000000' }, f)
    expect(calls[0].url.startsWith('https://aggregator-api.kyberswap.com/arc/api/v1/routes?')).toBe(true)
    const h = calls[0].init.headers as Record<string, string>
    expect(h['X-Api-Key']).toBeUndefined()
    expect(h['x-client-id']).toBe('SocialPay')
  })
})

describe('calling KyberSwap', () => {
  test('routes returns the route exactly as received', async () => {
    const { f } = fakeFetch(() => ({ body: { code: 0, data: { routeSummary, routerAddress: KYBER_ROUTER } } }))
    const out = await callKyber({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1000000' }, f)
    expect(out.routeSummary).toEqual(routeSummary)
  })

  test('build sends the unmodified route, slippage 50, source SocialPay, and returns the router, data and value', async () => {
    process.env.KYBERSWAP_API_KEY = KEY
    const { f, calls } = fakeFetch(() => ({ body: { code: 0, data: { amountOut: '936000', data: '0xabcdef', routerAddress: KYBER_ROUTER, transactionValue: '0', gasUsd: '0.01' } } }))
    const out = await callKyber(parseKyberRequest({ action: 'build', routeSummary, sender: USER, recipient: USER, slippageBps: 50, deadline: nowS() + 600 }), f)
    expect(calls[0].url).toBe('https://api.kyberswap.com/swap/arc/api/v1/route/build')
    const sent = JSON.parse(String(calls[0].init.body))
    expect(sent.routeSummary).toEqual(routeSummary)
    expect(sent.slippageTolerance).toBe(50)
    expect(sent.source).toBe('SocialPay')
    expect(sent.sender).toBe(USER)
    expect(sent.recipient).toBe(USER)
    expect(out).toMatchObject({ data: '0xabcdef', routerAddress: KYBER_ROUTER, transactionValue: '0' })
  })

  test('a route or transaction that points to another router is refused', async () => {
    const bad = '0x1111111111111111111111111111111111111111'
    const a = fakeFetch(() => ({ body: { code: 0, data: { routeSummary, routerAddress: bad } } }))
    await expect(callKyber({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1' }, a.f)).rejects.toMatchObject({ code: 'BAD_ROUTER' })
    const b = fakeFetch(() => ({ body: { code: 0, data: { amountOut: '1', data: '0xab', routerAddress: bad } } }))
    await expect(callKyber(parseKyberRequest({ action: 'build', routeSummary, sender: USER, recipient: USER, deadline: nowS() + 60 }), b.f)).rejects.toMatchObject({ code: 'BAD_ROUTER' })
  })

  test('errors are mapped: no route, rate limit, rejected key, timeout and offline', async () => {
    const noRoute = fakeFetch(() => ({ status: 400, body: { code: 4008, message: 'route not found' } }))
    await expect(callKyber({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1' }, noRoute.f)).rejects.toMatchObject({ status: 422, code: 'NO_ROUTE' })
    const limited = fakeFetch(() => ({ status: 429, body: {}, headers: { 'retry-after': '7' } }))
    await expect(callKyber({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1' }, limited.f)).rejects.toMatchObject({ status: 429, retryAfter: 7 })
    const revoked = fakeFetch(() => ({ status: 401, body: { message: 'bad key' } }))
    const e = await callKyber({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1' }, revoked.f).catch((x) => x)
    expect(e).toBeInstanceOf(KyberError)
    expect(e.code).toBe('NOT_CONFIGURED')
    expect(e.message).not.toContain('bad key')
    const offline = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch
    await expect(callKyber({ action: 'routes', tokenIn: USDC, tokenOut: EURC, amountIn: '1' }, offline)).rejects.toMatchObject({ code: 'UNAVAILABLE' })
  })

  test('one visitor cannot use more than the per-minute limit', () => {
    for (let i = 0; i < 90; i++) expect(kyberVisitorAllowed('a')).toBe(true)
    expect(kyberVisitorAllowed('a')).toBe(false)
    expect(kyberVisitorAllowed('b')).toBe(true)
  })
})

describe('the route handler never exposes the key', () => {
  test('GET and error replies carry no key', async () => {
    process.env.KYBERSWAP_API_KEY = KEY
    const { GET, POST } = await import('../../app/api/kyber/route')
    const get = await (GET() as Response).text()
    expect(get).toBe(JSON.stringify({ mode: 'gateway' }))
    const bad = await POST(new Request('http://x/api/kyber', { method: 'POST', body: JSON.stringify({ action: 'nope' }) }))
    expect(bad.status).toBe(400)
    expect(await bad.text()).not.toContain(KEY)
  })
})

describe('the swap screen side', () => {
  test('quotes go to our own /api/kyber and nothing talks to KyberSwap from the browser', async () => {
    const { SWAP_PROVIDERS } = await import('../../src/lib/swapProviders')
    const urls: string[] = []
    const real = globalThis.fetch
    globalThis.fetch = ((url: string, init: RequestInit) => {
      urls.push(String(url))
      const body = JSON.parse(String(init.body))
      if (body.action === 'routes') return Promise.resolve(new Response(JSON.stringify({ routeSummary, routerAddress: KYBER_ROUTER })))
      return Promise.resolve(new Response(JSON.stringify({ amountOut: '936000', data: '0xabcd', routerAddress: KYBER_ROUTER, transactionValue: '0' })))
    }) as unknown as typeof fetch
    try {
      const q = await SWAP_PROVIDERS.kyber.quote({ tokenIn: { address: USDC }, tokenOut: { address: EURC }, amountIn: 1_000_000n, slippageBps: 50, user: USER, client: {} } as never)
      expect(q.amountOut).toBe(936000n)
      expect(q.spender?.toLowerCase()).toBe(KYBER_ROUTER.toLowerCase())
      expect(urls.every((u) => u === '/api/kyber')).toBe(true)
    } finally { globalThis.fetch = real }
  })

  test('no route and rate limit show plain messages', async () => {
    const { SWAP_PROVIDERS } = await import('../../src/lib/swapProviders')
    const real = globalThis.fetch
    const req = { tokenIn: { address: USDC }, tokenOut: { address: EURC }, amountIn: 1n, slippageBps: 50, user: USER, client: {} } as never
    try {
      globalThis.fetch = (() => Promise.resolve(new Response(JSON.stringify({ error: { code: 'NO_ROUTE', message: 'x' } }), { status: 422 }))) as unknown as typeof fetch
      await expect(SWAP_PROVIDERS.kyber.quote(req)).rejects.toThrow('no route')
      globalThis.fetch = (() => Promise.resolve(new Response('{}', { status: 429 }))) as unknown as typeof fetch
      await expect(SWAP_PROVIDERS.kyber.quote(req)).rejects.toThrow('busy')
    } finally { globalThis.fetch = real }
  })
})
