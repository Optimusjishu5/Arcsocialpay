// @ts-nocheck
import { beforeEach, describe, expect, test } from 'bun:test'
import { loadAchswapAvailability, resetAchswapAvailability } from '../../src/hooks/useAchswapAvailable'

const reply = (body: unknown, ok = true) => () => Promise.resolve({ ok, json: () => Promise.resolve(body) }) as unknown as Promise<Response>

describe('AchSwap availability', () => {
  beforeEach(() => resetAchswapAvailability())

  test('two screens that ask at the same time both get the answer from one request', async () => {
    let calls = 0
    const f = () => { calls++; return reply({ configured: true })() }
    const [a, b] = await Promise.all([loadAchswapAvailability(f), loadAchswapAvailability(f)])
    expect(a).toBe(true)
    expect(b).toBe(true)
    expect(calls).toBe(1)
  })

  test('a screen that mounts after the first one started still gets true', async () => {
    let release: (v: unknown) => void = () => undefined
    const slow = () => new Promise((res) => { release = res }).then(() => reply({ configured: true })()) as Promise<Response>
    const first = loadAchswapAvailability(slow)
    const second = loadAchswapAvailability(slow) // mounted while the request is still running
    release(null)
    expect(await first).toBe(true)
    expect(await second).toBe(true)
  })

  test('true is remembered, so later screens do not ask again', async () => {
    let calls = 0
    const f = () => { calls++; return reply({ configured: true })() }
    await loadAchswapAvailability(f)
    expect(await loadAchswapAvailability(f)).toBe(true)
    expect(calls).toBe(1)
  })

  test('a "not configured" answer or a failure is not remembered', async () => {
    expect(await loadAchswapAvailability(reply({ configured: false }))).toBe(false)
    expect(await loadAchswapAvailability(() => Promise.reject(new Error('offline')))).toBeNull()
    expect(await loadAchswapAvailability(reply({ configured: true }))).toBe(true)
  })

  test('a server error counts as not available', async () => {
    expect(await loadAchswapAvailability(reply({}, false))).toBe(false)
  })
})
