// Message reactions against the real route handlers and a real SQLite database.
import { describe, expect, test, beforeAll } from 'bun:test'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'

const dbFile = `/tmp/socialpay-react-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
process.env.TURSO_DATABASE_URL = `file:${dbFile}`
process.env.TURSO_AUTH_TOKEN = 'test-token-not-a-secret'
process.env.CHAT_SESSION_SECRET = 'unit-test-session-secret-0123456789'

const A = privateKeyToAccount(generatePrivateKey())
const B = privateKeyToAccount(generatePrivateKey())
const C = privateKeyToAccount(generatePrivateKey())

type Handlers = {
  conv: typeof import('../../app/api/conversations/route')
  msg: typeof import('../../app/api/messages/route')
  react: typeof import('../../app/api/messages/react/route')
  challenge: typeof import('../../app/api/auth/challenge/route')
  session: typeof import('../../app/api/auth/session/route')
  auth: typeof import('../../src/lib/chatAuth')
}
let h: Handlers
const req = (path: string, method: string, token?: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

async function login(account: typeof A): Promise<string> {
  const ch = await h.challenge.POST(req('/api/auth/challenge', 'POST', undefined, { address: account.address }))
  const { challenge } = (await ch.json()) as { challenge: { address: string; nonce: string; issuedAt: number; expiresAt: number } }
  const signature = await account.signTypedData({
    domain: h.auth.LOGIN_DOMAIN, types: h.auth.LOGIN_TYPES, primaryType: 'ChatLogin',
    message: h.auth.loginTypedMessage({ address: account.address, nonce: challenge.nonce, issuedAt: challenge.issuedAt, expiresAt: challenge.expiresAt }),
  })
  const res = await h.session.POST(req('/api/auth/session', 'POST', undefined, { challenge, signature }))
  return ((await res.json()) as { token: string }).token
}

const DM = 'reactconv_ab_0001'
let tokenA = ''
let tokenB = ''
let tokenC = ''

const reactionsSeenBy = async (token: string) => {
  const r = await h.msg.GET(req(`/api/messages?conversationId=${DM}`, 'GET', token))
  expect(r.status).toBe(200)
  const list = ((await r.json()) as { messages: { id: string; reactions?: Record<string, string[]> }[] }).messages
  return list.find((m) => m.id === 'rm1')?.reactions
}

beforeAll(async () => {
  h = {
    conv: await import('../../app/api/conversations/route'),
    msg: await import('../../app/api/messages/route'),
    react: await import('../../app/api/messages/react/route'),
    challenge: await import('../../app/api/auth/challenge/route'),
    session: await import('../../app/api/auth/session/route'),
    auth: await import('../../src/lib/chatAuth'),
  }
  tokenA = await login(A); tokenB = await login(B); tokenC = await login(C)
  expect((await h.conv.POST(req('/api/conversations', 'POST', tokenA, { id: DM, participants: [A.address, B.address], createdAt: Date.now() }))).status).toBe(200)
  const sent = await h.msg.POST(req('/api/messages', 'POST', tokenA, { id: 'rm1', conversationId: DM, senderAddress: A.address, content: 'Good day', createdAt: Date.now() }))
  expect(sent.status).toBe(200)
})

describe('message reactions', () => {
  test('a member can react and both members see it', async () => {
    const res = await h.react.POST(req('/api/messages/react', 'POST', tokenB, { messageId: 'rm1', emoji: '🙏' }))
    expect(res.status).toBe(200)
    expect(await reactionsSeenBy(tokenA)).toEqual({ '🙏': [B.address.toLowerCase()] })
    expect(await reactionsSeenBy(tokenB)).toEqual({ '🙏': [B.address.toLowerCase()] })
  })

  test('each wallet has one reaction: a new one replaces the old', async () => {
    await h.react.POST(req('/api/messages/react', 'POST', tokenB, { messageId: 'rm1', emoji: '🔥' }))
    await h.react.POST(req('/api/messages/react', 'POST', tokenA, { messageId: 'rm1', emoji: '🔥' }))
    const r = await reactionsSeenBy(tokenA)
    expect(Object.keys(r ?? {})).toEqual(['🔥'])
    expect((r?.['🔥'] ?? []).length).toBe(2)
  })

  test('null removes your reaction', async () => {
    await h.react.POST(req('/api/messages/react', 'POST', tokenB, { messageId: 'rm1', emoji: null }))
    expect(await reactionsSeenBy(tokenA)).toEqual({ '🔥': [A.address.toLowerCase()] })
  })

  test('an outsider cannot react and the reaction is not stored', async () => {
    const res = await h.react.POST(req('/api/messages/react', 'POST', tokenC, { messageId: 'rm1', emoji: '✅' }))
    expect(res.status).toBe(404)
    expect(JSON.stringify(await reactionsSeenBy(tokenA))).not.toContain(C.address.toLowerCase())
  })

  test('an emoji that is not on the list is refused', async () => {
    for (const emoji of ['💩', 'x', 7, '', { a: 1 }]) {
      const res = await h.react.POST(req('/api/messages/react', 'POST', tokenA, { messageId: 'rm1', emoji }))
      expect(res.status).toBe(400)
    }
  })

  test('signing in is required, and a message that does not exist is not found', async () => {
    expect((await h.react.POST(req('/api/messages/react', 'POST', undefined, { messageId: 'rm1', emoji: '👍' }))).status).toBe(401)
    expect((await h.react.POST(req('/api/messages/react', 'POST', tokenA, { messageId: 'nope', emoji: '👍' }))).status).toBe(404)
  })
})
