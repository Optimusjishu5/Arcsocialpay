// @ts-nocheck
import { describe, expect, test } from 'bun:test'
import config from '../../next.config.mjs'
import { APP_SEGMENTS } from '../../src/lib/appRouteNames'

describe('the old /app addresses are redirected for good', () => {
  test('every rule is permanent, and /app comes first', async () => {
    const rules = await config.redirects()
    expect(rules.length).toBeGreaterThan(0)
    for (const r of rules) expect(r.permanent).toBe(true)
    expect(rules[0]).toMatchObject({ source: '/app', destination: '/home' })
  })

  test('Send and Receive keep their meaning', async () => {
    const rules = await config.redirects()
    expect(rules.find((r) => r.source === '/app/send')?.destination).toBe('/pay?mode=send')
    expect(rules.find((r) => r.source === '/app/receive')?.destination).toBe('/pay?mode=receive')
  })

  test('the screen rule lists exactly the screens the app serves, and the catch-all goes to /home last', async () => {
    const rules = await config.redirects()
    const screenRule = rules.find((r) => r.source.startsWith('/app/:screen('))!
    const listed = screenRule.source.slice(screenRule.source.indexOf('(') + 1, -1).split('|').sort()
    expect([...APP_SEGMENTS].sort()).toEqual(listed)
    expect(screenRule.destination).toBe('/:screen')
    const last = rules[rules.length - 1]
    expect(last).toMatchObject({ source: '/app/:rest*', destination: '/home' })
  })

  test('no redirect sends anything to /app again', async () => {
    for (const r of await config.redirects()) expect(r.destination.startsWith('/app')).toBe(false)
  })
})
