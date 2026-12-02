// The shared poller: same pace while someone is using the page, slower when idle, never overlapping.
import { describe, expect, test } from 'bun:test'
import { IDLE_AFTER_MS, nextDelay, startPoller } from '../../src/lib/poller'

describe('nextDelay', () => {
  test('keeps the normal pace while the page is in use', () => {
    expect(nextDelay({ baseMs: 4000 }, 1000)).toBe(4000)
    expect(nextDelay({ baseMs: 4000 }, IDLE_AFTER_MS - 1)).toBe(4000)
  })
  test('slows down by the idle factor once idle, up to the cap', () => {
    expect(nextDelay({ baseMs: 4000 }, IDLE_AFTER_MS)).toBe(12_000)
    expect(nextDelay({ baseMs: 4000, idleFactor: 10, maxMs: 20_000 }, IDLE_AFTER_MS)).toBe(20_000)
  })
  test('a factor of 1 never slows down, and a base above the cap is kept', () => {
    expect(nextDelay({ baseMs: 2000, idleFactor: 1 }, 10 * IDLE_AFTER_MS)).toBe(2000)
    expect(nextDelay({ baseMs: 30_000, maxMs: 15_000 }, 10 * IDLE_AFTER_MS)).toBe(30_000)
  })
})

describe('startPoller', () => {
  const listeners: Record<string, Array<() => void>> = {}
  const g = globalThis as Record<string, unknown>
  const doc = {
    visibilityState: 'visible',
    addEventListener: (e: string, f: () => void) => { (listeners[e] ??= []).push(f) },
    removeEventListener: (e: string, f: () => void) => { listeners[e] = (listeners[e] ?? []).filter((x) => x !== f) },
  }
  g.window = { addEventListener: () => {} }
  g.document = doc
  const fire = (e: string) => (listeners[e] ?? []).forEach((f) => f())
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

  test('runs on a timer, pauses when hidden, and runs again when visible', async () => {
    let n = 0
    const stop = startPoller(() => { n++ }, { baseMs: 20, idleFactor: 1 })
    await wait(90)
    expect(n).toBeGreaterThanOrEqual(2)
    doc.visibilityState = 'hidden'; fire('visibilitychange')
    const atHide = n
    await wait(90)
    expect(n).toBe(atHide)
    doc.visibilityState = 'visible'; fire('visibilitychange')
    await wait(15)
    expect(n).toBeGreaterThan(atHide)
    stop()
    const after = n
    await wait(60)
    expect(n).toBe(after)
  })

  test('never overlaps a slow run', async () => {
    let active = 0, peak = 0
    const stop = startPoller(async () => { active++; peak = Math.max(peak, active); await wait(50); active-- }, { baseMs: 5, idleFactor: 1 })
    await wait(200)
    stop()
    expect(peak).toBe(1)
  })

  test('runs once more on hide when asked', async () => {
    let n = 0
    const stop = startPoller(() => { n++ }, { baseMs: 10_000, runOnHide: true })
    doc.visibilityState = 'hidden'; fire('visibilitychange')
    await wait(10)
    expect(n).toBe(1)
    stop()
    doc.visibilityState = 'visible'
  })
})
