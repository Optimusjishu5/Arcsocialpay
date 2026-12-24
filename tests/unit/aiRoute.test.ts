// /api/ai: only a signed-in wallet gets in, nothing leaks the key, and a missing key switches the assistant off.
import { afterEach, beforeAll, describe, expect, test } from 'bun:test'

const ME = '0x180D51df0C75495303095DF858874fCCBe487c61'
const SECRET_KEY = 'sk-test-this-must-never-appear-in-a-response-0123456789'

process.env.CHAT_SESSION_SECRET = 'unit-test-session-secret-1234567890'
delete process.env.OPENAI_API_KEY

let route: typeof import('../../app/api/ai/route')
let mintSession: typeof import('../../lib/session').mintSession

beforeAll(async () => {
  route = await import('../../app/api/ai/route')
  mintSession = (await import('../../lib/session')).mintSession
})

afterEach(() => { delete process.env.OPENAI_API_KEY })

const post = (body: unknown, token?: string) =>
  route.POST(new Request('http://localhost/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }))

describe('POST /api/ai', () => {
  test('refuses a caller who is not signed in', async () => {
    const res = await post({ messages: [{ role: 'user', content: 'hi' }] })
    expect(res.status).toBe(401)
    const bad = await post({ messages: [{ role: 'user', content: 'hi' }] }, 'not-a-token')
    expect(bad.status).toBe(401)
  })
  test('a signed-in wallet gets "not switched on" when no key is set', async () => {
    const s = mintSession(ME)
    expect(s).not.toBeNull()
    const res = await post({ messages: [{ role: 'user', content: 'hi' }] }, s!.token)
    expect(res.status).toBe(503)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('not_configured')
  })
  test('a bad body is refused before any model call', async () => {
    process.env.OPENAI_API_KEY = SECRET_KEY
    const s = mintSession(ME)!
    const res = await post({ messages: [] }, s.token)
    expect(res.status).toBe(400)
    const text = await res.text()
    expect(text).not.toContain(SECRET_KEY)
  })
  test('a private key in the message is refused and never echoed', async () => {
    process.env.OPENAI_API_KEY = SECRET_KEY
    const s = mintSession(ME)!
    const key = '0x' + 'cd'.repeat(32)
    const res = await post({ messages: [{ role: 'user', content: key }] }, s.token)
    expect(res.status).toBe(400)
    const text = await res.text()
    expect(text).not.toContain(key)
    expect(text).not.toContain(SECRET_KEY)
  })
  test('the availability check never reveals the key', async () => {
    process.env.OPENAI_API_KEY = SECRET_KEY
    const text = await route.GET().text()
    expect(text).not.toContain(SECRET_KEY)
    expect(JSON.parse(text)).toEqual({ available: true })
  })
})
