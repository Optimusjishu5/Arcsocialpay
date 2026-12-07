import { describe, expect, test, beforeEach } from 'bun:test'
import { clearCache, fetchCached, invalidate, peek, setCached, subscribeKey } from '../../src/lib/dataCache'
import { HttpError, fetchJson, latestOnly, withRetry } from '../../src/lib/fetchJson'

beforeEach(() => clearCache())

describe('fetchCached', () => {
  test('serves a fresh value without calling the fetcher again', async () => {
    let calls = 0
    const f = async () => { calls++; return 'a' }
    expect(await fetchCached('k', f, { ttl: 1000 })).toBe('a')
    expect(await fetchCached('k', f, { ttl: 1000 })).toBe('a')
    expect(calls).toBe(1)
  })

  test('identical simultaneous requests share one call', async () => {
    let calls = 0
    const f = async () => { calls++; await new Promise((r) => setTimeout(r, 20)); return 7 }
    const [a, b, c] = await Promise.all([fetchCached('s', f, { ttl: 1000 }), fetchCached('s', f, { ttl: 1000 }), fetchCached('s', f, { ttl: 1000 })])
    expect([a, b, c]).toEqual([7, 7, 7])
    expect(calls).toBe(1)
  })

  test('stale value stays readable while a refresh runs, and invalidate marks it out of date', async () => {
    setCached('bal', '5')
    invalidate('bal')
    expect(peek<string>('bal')?.value).toBe('5')
    expect(peek<string>('bal')?.at).toBe(0)
    const v = await fetchCached('bal', async () => '6', { ttl: 1000 })
    expect(v).toBe('6')
    expect(peek<string>('bal')?.value).toBe('6')
  })

  test('a failed refresh keeps the last good value', async () => {
    setCached('x', 'good')
    invalidate('x')
    await expect(fetchCached('x', async () => { throw new Error('down') }, { ttl: 1000, retries: 0 })).rejects.toThrow('down')
    expect(peek<string>('x')?.value).toBe('good')
  })

  test('retries a failing fetch and then succeeds', async () => {
    let n = 0
    const v = await fetchCached('r', async () => { n++; if (n < 3) throw new Error('flaky'); return 'ok' }, { ttl: 1000, retries: 3 })
    expect(v).toBe('ok')
    expect(n).toBe(3)
  })

  test('notifies subscribers when a value is set', () => {
    let hits = 0
    const off = subscribeKey('n', () => { hits++ })
    setCached('n', 1)
    setCached('n', 2)
    off()
    setCached('n', 3)
    expect(hits).toBe(2)
  })

  test('invalidate by prefix touches every matching key', () => {
    setCached('quote:a', 1)
    setCached('quote:b', 2)
    setCached('other', 3)
    invalidate('quote:')
    expect(peek('quote:a')?.at).toBe(0)
    expect(peek('quote:b')?.at).toBe(0)
    expect(peek('other')?.at).not.toBe(0)
  })
})

describe('fetchJson and retries', () => {
  test('withRetry stops at once on abort', async () => {
    const ctrl = new AbortController()
    let n = 0
    const p = withRetry(async () => { n++; throw new Error('x') }, { retries: 5, baseMs: 200, signal: ctrl.signal })
    setTimeout(() => ctrl.abort(), 20)
    await expect(p).rejects.toBeDefined()
    expect(n).toBeLessThan(3)
  })

  test('does not retry a 4xx', async () => {
    const real = globalThis.fetch
    let calls = 0
    globalThis.fetch = (async () => { calls++; return new Response(JSON.stringify({ error: 'nope' }), { status: 400 }) }) as typeof fetch
    try {
      await expect(fetchJson('http://x', { retries: 3, baseMs: 5 })).rejects.toBeInstanceOf(HttpError)
      expect(calls).toBe(1)
    } finally { globalThis.fetch = real }
  })

  test('retries a 503 then returns the JSON', async () => {
    const real = globalThis.fetch
    let calls = 0
    globalThis.fetch = (async () => {
      calls++
      return calls < 2 ? new Response('{}', { status: 503 }) : new Response(JSON.stringify({ ok: true }), { status: 200 })
    }) as typeof fetch
    try {
      expect(await fetchJson<{ ok: boolean }>('http://x', { retries: 2, baseMs: 5 })).toEqual({ ok: true })
      expect(calls).toBe(2)
    } finally { globalThis.fetch = real }
  })

  test('latestOnly aborts the previous request', () => {
    const l = latestOnly()
    const a = l.start()
    const b = l.start()
    expect(a.aborted).toBe(true)
    expect(b.aborted).toBe(false)
  })
})
