// @ts-nocheck
import { describe, expect, test } from 'bun:test'
import { APP_SEGMENTS, buildUrl, parseRoute, sameRoute, segmentOf } from '../../src/lib/appRoutes'

const ADDR = '0xff69c7Bcd38cA45D804c285b551C4988fB74463f'

describe('every screen has its own top-level address', () => {
  const table: [string, string][] = [
    ['/home', 'home'], ['/pay', 'pay'], ['/swap', 'swap'], ['/bridge', 'bridge'], ['/activity', 'activity'],
    ['/messages', 'messages'], ['/explore', 'explore'], ['/alerts', 'notifications'], ['/profile', 'profile'],
    ['/analytics', 'analytics'], ['/settings', 'settings'],
  ]
  for (const [path, view] of table) {
    test(`${path} opens ${view}`, () => {
      expect(parseRoute(path)?.view).toBe(view)
    })
  }
  test('the address of each screen is the one in the list, with no hash and no /app', () => {
    expect(buildUrl({ view: 'home' })).toBe('/home')
    expect(buildUrl({ view: 'notifications' })).toBe('/alerts')
    expect(buildUrl({ view: 'swap' })).toBe('/swap')
    expect(buildUrl({ view: 'analytics' })).toBe('/analytics')
    for (const v of ['home', 'pay', 'swap', 'bridge', 'activity', 'messages', 'explore', 'notifications', 'profile', 'analytics', 'settings'] as const) {
      const url = buildUrl({ view: v })
      expect(url).not.toContain('#')
      expect(url.startsWith('/app')).toBe(false)
      expect(parseRoute(url)?.view).toBe(v)
    }
  })
  test('the server knows exactly these words', () => {
    expect([...APP_SEGMENTS].sort()).toEqual(['activity', 'ai', 'alerts', 'analytics', 'bridge', 'explore', 'home', 'messages', 'pay', 'profile', 'settings', 'swap'])
  })
})

describe('what is not a screen', () => {
  test('is not a route (the landing page and the old /app are not screens)', () => {
    for (const p of ['/', '/app', '/app/swap', '/nope', '/swap/extra', '/swap.html', '/docs', '/api/messages', '/send', '/receive', '/../x']) expect(parseRoute(p)).toBeNull()
  })
  test('trailing slash and capitals are the same screen', () => {
    expect(parseRoute('/swap/')?.view).toBe('swap')
    expect(parseRoute('/Swap')?.view).toBe('swap')
    expect(segmentOf('/Alerts/')).toBe('alerts')
  })
})

describe('Pay modes live in the query', () => {
  test('send and receive are /pay?mode=...', () => {
    expect(buildUrl({ view: 'pay', extra: { mode: 'send' } })).toBe('/pay?mode=send')
    expect(buildUrl({ view: 'pay', extra: { mode: 'receive' } })).toBe('/pay?mode=receive')
    expect(buildUrl({ view: 'pay', extra: { mode: 'request' } })).toBe('/pay?mode=request')
    expect(buildUrl({ view: 'pay' })).toBe('/pay')
    expect(parseRoute('/pay', '?mode=receive')).toEqual({ view: 'pay', extra: { mode: 'receive' } })
    expect(parseRoute('/pay')).toEqual({ view: 'pay', extra: undefined })
    expect(parseRoute('/pay', '?mode=hack')?.extra).toBeUndefined()
  })
})

describe('what a screen needs travels in the address', () => {
  test('a chat', () => {
    const url = buildUrl({ view: 'messages', extra: { convId: 'conv:abc-123' } })
    expect(url).toBe('/messages?c=conv%3Aabc-123')
    const [path, q] = url.split('?')
    expect(parseRoute(path, `?${q}`)).toEqual({ view: 'messages', extra: { convId: 'conv:abc-123' } })
    expect(parseRoute('/messages', '?c=<script>')).toEqual({ view: 'messages' })
  })
  test("someone else's profile needs a valid address", () => {
    const url = buildUrl({ view: 'profile', extra: { address: ADDR } })
    const [path, q] = url.split('?')
    expect(parseRoute(path, `?${q}`)?.extra?.address).toBe(ADDR)
    expect(parseRoute('/profile', '?a=nope')).toEqual({ view: 'profile' })
    expect(buildUrl({ view: 'profile' })).toBe('/profile')
  })
  test('a payment request round trips, with the expiry in seconds in the address', () => {
    const state = { view: 'pay' as const, extra: { mode: 'send', recipient: ADDR, amount: '12.5', memo: 'Dinner', exp: '1790000000000', via: 'split' } }
    const url = buildUrl(state)
    expect(url.startsWith('/pay?')).toBe(true)
    expect(url).toContain('exp=1790000000')
    const [path, q] = url.split('?')
    expect(parseRoute(path, `?${q}`)).toEqual({ view: 'pay', extra: state.extra })
  })
  test('bad request values are dropped, not trusted', () => {
    const r = parseRoute('/pay', '?pay=0x123&amount=abc&exp=-5&memo=' + 'x'.repeat(500))
    expect(r?.extra?.recipient).toBeUndefined()
    expect(r?.extra?.amount).toBeUndefined()
    expect(r?.extra?.exp).toBeUndefined()
    expect((r?.extra?.memo ?? '').length).toBeLessThan(500)
  })
})

describe('old payment links', () => {
  test('/?pay=0x... opens Pay with the request; / alone is the landing page, not a screen', () => {
    expect(parseRoute('/', `?pay=${ADDR}&amount=3`)).toEqual({ view: 'pay', extra: { mode: 'send', recipient: ADDR, amount: '3' } })
    expect(parseRoute('/', '')).toBeNull()
    expect(parseRoute('/', '?pay=garbage')).toBeNull()
  })
})

describe('same screen', () => {
  test('is detected, so the same address is not pushed twice', () => {
    expect(sameRoute({ view: 'swap' }, { view: 'swap' })).toBe(true)
    expect(sameRoute({ view: 'swap' }, { view: 'bridge' })).toBe(false)
    expect(sameRoute({ view: 'messages', extra: { convId: 'a' } }, { view: 'messages', extra: { convId: 'b' } })).toBe(false)
  })
})
