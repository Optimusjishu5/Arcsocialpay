// @ts-nocheck
import { describe, expect, test } from 'bun:test'
import { APP_SEGMENTS, buildUrl, parseRoute, sameRoute, segmentOf } from '../../src/lib/appRoutes'

const ADDR = '0xff69c7Bcd38cA45D804c285b551C4988fB74463f'

describe('every screen has its own address', () => {
  const table: [string, string][] = [
    ['/app', 'home'], ['/app/pay', 'pay'], ['/app/swap', 'swap'], ['/app/bridge', 'bridge'], ['/app/activity', 'activity'],
    ['/app/messages', 'messages'], ['/app/explore', 'explore'], ['/app/alerts', 'notifications'], ['/app/profile', 'profile'],
    ['/app/analytics', 'analytics'], ['/app/settings', 'settings'], ['/app/send', 'pay'], ['/app/receive', 'pay'],
  ]
  for (const [path, view] of table) {
    test(`${path} opens ${view}`, () => {
      expect(parseRoute(path)?.view).toBe(view)
    })
  }
  test('the address of each screen is the one in the list, with no hash', () => {
    expect(buildUrl({ view: 'home' })).toBe('/app')
    expect(buildUrl({ view: 'notifications' })).toBe('/app/alerts')
    expect(buildUrl({ view: 'swap' })).toBe('/app/swap')
    expect(buildUrl({ view: 'analytics' })).toBe('/app/analytics')
    for (const v of ['home', 'pay', 'swap', 'bridge', 'activity', 'messages', 'explore', 'notifications', 'profile', 'analytics', 'settings'] as const) {
      expect(buildUrl({ view: v })).not.toContain('#')
      expect(parseRoute(buildUrl({ view: v }))?.view).toBe(v)
    }
  })
  test('the server knows exactly these words', () => {
    expect([...APP_SEGMENTS].sort()).toEqual(['activity', 'alerts', 'analytics', 'bridge', 'explore', 'messages', 'pay', 'profile', 'receive', 'send', 'settings', 'swap'])
  })
})

describe('unknown addresses', () => {
  test('are not routes', () => {
    for (const p of ['/app/nope', '/app/swap/extra', '/app/../x', '/appx', '/x', '/app/%2e', '/app/swap.html', '/app//pay//x']) expect(parseRoute(p)).toBeNull()
  })
  test('trailing slash and capitals are the same screen', () => {
    expect(parseRoute('/app/')?.view).toBe('home')
    expect(parseRoute('/app/swap/')?.view).toBe('swap')
    expect(parseRoute('/APP/Swap')?.view).toBe('swap')
    expect(segmentOf('/app/Alerts/')).toBe('alerts')
  })
})

describe('Send and Receive', () => {
  test('are Pay in that mode', () => {
    expect(parseRoute('/app/send')).toEqual({ view: 'pay', extra: { mode: 'send' } })
    expect(parseRoute('/app/receive')).toEqual({ view: 'pay', extra: { mode: 'receive' } })
    expect(parseRoute('/app/pay')).toEqual({ view: 'pay', extra: undefined })
  })
  test('the Home shortcuts get the short addresses, the other modes use ?mode=', () => {
    expect(buildUrl({ view: 'pay', extra: { mode: 'send' } })).toBe('/app/send')
    expect(buildUrl({ view: 'pay', extra: { mode: 'receive' } })).toBe('/app/receive')
    expect(buildUrl({ view: 'pay', extra: { mode: 'request' } })).toBe('/app/pay?mode=request')
    expect(parseRoute('/app/pay', '?mode=split')?.extra?.mode).toBe('split')
    expect(parseRoute('/app/pay', '?mode=hack')?.extra).toBeUndefined()
  })
})

describe('what a screen needs travels in the address', () => {
  test('a chat', () => {
    const url = buildUrl({ view: 'messages', extra: { convId: 'conv:abc-123' } })
    expect(url).toBe('/app/messages?c=conv%3Aabc-123')
    const [path, q] = url.split('?')
    expect(parseRoute(path, `?${q}`)).toEqual({ view: 'messages', extra: { convId: 'conv:abc-123' } })
    expect(parseRoute('/app/messages', '?c=<script>')).toEqual({ view: 'messages' })
  })
  test("someone else's profile needs a valid address", () => {
    const url = buildUrl({ view: 'profile', extra: { address: ADDR } })
    const [path, q] = url.split('?')
    expect(parseRoute(path, `?${q}`)?.extra?.address).toBe(ADDR)
    expect(parseRoute('/app/profile', '?a=nope')).toEqual({ view: 'profile' })
    expect(buildUrl({ view: 'profile' })).toBe('/app/profile')
  })
  test('a payment request round trips, with the expiry in seconds in the address', () => {
    const state = { view: 'pay' as const, extra: { mode: 'send', recipient: ADDR, amount: '12.5', memo: 'Dinner', exp: '1790000000000', via: 'split' } }
    const url = buildUrl(state)
    expect(url.startsWith('/app/send?')).toBe(true)
    expect(url).toContain('exp=1790000000')
    const [path, q] = url.split('?')
    expect(parseRoute(path, `?${q}`)).toEqual({ view: 'pay', extra: state.extra })
  })
  test('bad request values are dropped, not trusted', () => {
    const r = parseRoute('/app/pay', '?pay=0x123&amount=abc&exp=-5&memo=' + 'x'.repeat(500))
    expect(r?.extra?.recipient).toBeUndefined()
    expect(r?.extra?.amount).toBeUndefined()
    expect(r?.extra?.exp).toBeUndefined()
    expect((r?.extra?.memo ?? '').length).toBeLessThan(500)
  })
})

describe('old payment links', () => {
  test('/?pay=0x... opens Pay with the request, and / alone is home', () => {
    expect(parseRoute('/', `?pay=${ADDR}&amount=3`)).toEqual({ view: 'pay', extra: { mode: 'send', recipient: ADDR, amount: '3' } })
    expect(parseRoute('/', '')?.view).toBe('home')
    expect(parseRoute('/', '?pay=garbage')?.view).toBe('home')
  })
})

describe('same screen', () => {
  test('is detected, so the same address is not pushed twice', () => {
    expect(sameRoute({ view: 'swap' }, { view: 'swap' })).toBe(true)
    expect(sameRoute({ view: 'swap' }, { view: 'bridge' })).toBe(false)
    expect(sameRoute({ view: 'messages', extra: { convId: 'a' } }, { view: 'messages', extra: { convId: 'b' } })).toBe(false)
  })
})
