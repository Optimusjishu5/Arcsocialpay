// @ts-nocheck
import { describe, expect, test } from 'bun:test'
import { createRouter } from '../../src/lib/appRouter'

/** A tiny browser: an address, a history list, and Back/Forward that fire popstate. */
function fakeBrowser(start: string) {
  const entries = [start]
  let i = 0
  const handlers: Record<string, Set<() => void>> = {}
  const parts = () => { const u = new URL(entries[i], 'https://x.test'); return { pathname: u.pathname, search: u.search } }
  const win = {
    get location() { return parts() },
    history: {
      pushState: (_d: unknown, _u: string, url?: string | null) => { entries.splice(i + 1); entries.push(String(url)); i++ },
      replaceState: (_d: unknown, _u: string, url?: string | null) => { entries[i] = String(url) },
    },
    addEventListener: (t: string, fn: () => void) => { (handlers[t] ??= new Set()).add(fn) },
    removeEventListener: (t: string, fn: () => void) => { handlers[t]?.delete(fn) },
  }
  const fire = (t: string) => handlers[t]?.forEach((f) => f())
  return {
    win, entries: () => entries.slice(), index: () => i,
    back() { if (i > 0) { i--; fire('popstate') } },
    forward() { if (i < entries.length - 1) { i++; fire('popstate') } },
  }
}

describe('opening screens changes the address', () => {
  test('navigate adds a history entry, with no reload', () => {
    const b = fakeBrowser('/app')
    const r = createRouter(b.win)
    r.navigate('swap')
    r.navigate('bridge')
    expect(b.entries()).toEqual(['/app', '/app/swap', '/app/bridge'])
    expect(r.parseKey(r.getKey()).view).toBe('bridge')
  })

  test('the same address twice adds nothing', () => {
    const b = fakeBrowser('/app/swap')
    const r = createRouter(b.win)
    r.navigate('swap')
    expect(b.entries()).toEqual(['/app/swap'])
  })

  test('replace changes the address without a new entry', () => {
    const b = fakeBrowser('/app')
    const r = createRouter(b.win)
    r.navigate('pay', undefined, { replace: true })
    expect(b.entries()).toEqual(['/app/pay'])
  })

  test('the Home shortcuts open /app/send and /app/receive', () => {
    const b = fakeBrowser('/app')
    const r = createRouter(b.win)
    r.navigate('pay', { mode: 'send' })
    r.navigate('pay', { mode: 'receive' })
    expect(b.entries()).toEqual(['/app', '/app/send', '/app/receive'])
  })
})

describe('Back and Forward', () => {
  test('move between screens and tell the listeners', () => {
    const b = fakeBrowser('/app')
    const r = createRouter(b.win)
    const seen: string[] = []
    const off = r.subscribe(() => seen.push(r.parseKey(r.getKey()).view))
    r.navigate('swap')
    r.navigate('bridge')
    b.back()
    b.back()
    b.forward()
    expect(seen).toEqual(['swap', 'bridge', 'swap', 'home', 'swap'])
    off()
  })

  test('listening stops when the last listener leaves', () => {
    const b = fakeBrowser('/app')
    const r = createRouter(b.win)
    const off = r.subscribe(() => undefined)
    off()
    let called = false
    const off2 = r.subscribe(() => { called = true })
    r.navigate('swap')
    expect(called).toBe(true)
    off2()
  })
})

describe('arriving on an address', () => {
  test('an unknown /app/... address is replaced by /app, not added', () => {
    const b = fakeBrowser('/app/does-not-exist')
    const r = createRouter(b.win)
    r.normalize()
    expect(b.entries()).toEqual(['/app'])
    expect(b.index()).toBe(0)
  })

  test('a known address is left alone', () => {
    const b = fakeBrowser('/app/swap')
    const r = createRouter(b.win)
    r.normalize()
    expect(b.entries()).toEqual(['/app/swap'])
  })

  test('an old payment link becomes /app/pay and keeps the request', () => {
    const b = fakeBrowser('/?pay=0xff69c7Bcd38cA45D804c285b551C4988fB74463f&amount=5')
    const r = createRouter(b.win)
    r.normalize()
    expect(b.entries()).toEqual(['/app/send?pay=0xff69c7Bcd38cA45D804c285b551C4988fB74463f&amount=5'])
    expect(r.parseKey(r.getKey())).toEqual({ view: 'pay', extra: { mode: 'send', recipient: '0xff69c7Bcd38cA45D804c285b551C4988fB74463f', amount: '5' } })
  })

  test('a chat opened from an alert is shareable and survives a refresh', () => {
    const b = fakeBrowser('/app')
    const r = createRouter(b.win)
    r.navigate('messages', { convId: 'conv-1' })
    const fresh = createRouter(fakeBrowser(b.entries()[1]).win) // "refresh": a new page at the same address
    expect(fresh.parseKey(fresh.getKey())).toEqual({ view: 'messages', extra: { convId: 'conv-1' } })
  })
})
