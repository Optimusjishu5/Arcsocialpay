// Wallet A and Wallet B against the real route handlers and a real SQLite database:
// the saved preview line only moves forward, and a payment card reaches the recipient.
import { describe, expect, test, beforeAll } from 'bun:test'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'

const dbFile = `/tmp/socialpay-lastmsg-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
process.env.TURSO_DATABASE_URL = `file:${dbFile}`
process.env.TURSO_AUTH_TOKEN = 'test-token-not-a-secret'
process.env.CHAT_SESSION_SECRET = 'unit-test-session-secret-0123456789'

const A = privateKeyToAccount(generatePrivateKey())
const B = privateKeyToAccount(generatePrivateKey())
const C = privateKeyToAccount(generatePrivateKey())

type Handlers = {
  conv: typeof import('../../app/api/conversations/route')
  msg: typeof import('../../app/api/messages/route')
  sess: typeof import('../../lib/session')
  check: typeof import('../../lib/paymentCheck')
}
let h: Handlers
let tokenA = ''
let tokenB = ''
let tokenC = ''

const req = (path: string, method: string, token?: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

type Preview = { id: string; content: string; createdAt: number; status: string; paymentTx?: { txHash: string; amount: string } } | null
const previewFor = async (token: string, convId: string): Promise<Preview> => {
  const r = await h.conv.GET(req('/api/conversations', 'GET', token))
  const list = ((await r.json()) as { conversations: { id: string; lastMessage: Preview }[] }).conversations
  return list.find((c) => c.id === convId)?.lastMessage ?? null
}
const messagesFor = async (token: string, convId: string) =>
  ((await (await h.msg.GET(req(`/api/messages?conversationId=${convId}`, 'GET', token))).json()) as { messages: { id: string; content: string; paymentTx?: { txHash: string; amount: string } }[] }).messages

let n = 0
const post = (token: string, from: string, convId: string, content: string, createdAt: number, extra: Record<string, unknown> = {}) =>
  h.msg.POST(req('/api/messages', 'POST', token, { id: `msg${Date.now().toString(36)}${++n}`, conversationId: convId, senderAddress: from, content, createdAt, ...extra }))

beforeAll(async () => {
  h = {
    conv: await import('../../app/api/conversations/route'),
    msg: await import('../../app/api/messages/route'),
    sess: await import('../../lib/session'),
    check: await import('../../lib/paymentCheck'),
  }
  tokenA = h.sess.mintSession(A.address)!.token
  tokenB = h.sess.mintSession(B.address)!.token
  tokenC = h.sess.mintSession(C.address)!.token
})

const DM = 'dm_preview_00001'

describe('the saved preview only moves forward', () => {
  test('a message that arrives late does not replace a newer preview', async () => {
    expect((await h.conv.POST(req('/api/conversations', 'POST', tokenA, { id: DM, participants: [A.address, B.address], createdAt: 1 }))).status).toBe(200)
    const t = Date.now()
    expect((await post(tokenB, B.address, DM, 'newest reply', t + 2000)).status).toBe(200)
    expect((await post(tokenA, A.address, DM, 'older message uploaded late', t)).status).toBe(200)
    expect((await post(tokenA, A.address, DM, 'middle message', t + 1000)).status).toBe(200)
    for (const token of [tokenA, tokenB]) expect((await previewFor(token, DM))?.content).toBe('newest reply')
    // The late messages are still stored and delivered, in order.
    expect((await messagesFor(tokenB, DM)).map((m) => m.content)).toEqual(['older message uploaded late', 'middle message', 'newest reply'])
  })

  test('a newer message does move the preview, for both wallets', async () => {
    const t = Date.now() + 10_000
    await post(tokenA, A.address, DM, 'brand new', t)
    for (const token of [tokenA, tokenB]) expect((await previewFor(token, DM))?.content).toBe('brand new')
  })

  test('sending the same message again changes only its status, and the preview stays the newest', async () => {
    const t = Date.now() + 20_000
    const id = 'resend_00000001'
    await h.msg.POST(req('/api/messages', 'POST', tokenA, { id, conversationId: DM, senderAddress: A.address, content: 'to be resent', createdAt: t, status: 'sent' }))
    await post(tokenB, B.address, DM, 'even newer', t + 500)
    // Resending the earlier message (a retry, with a new status) must not push it ahead of the newer one.
    await h.msg.POST(req('/api/messages', 'POST', tokenA, { id, conversationId: DM, senderAddress: A.address, content: 'CHANGED TEXT', createdAt: t, status: 'delivered' }))
    expect((await previewFor(tokenA, DM))?.content).toBe('even newer')
    const stored = (await messagesFor(tokenA, DM)).find((m) => m.id === id)
    expect(stored?.content).toBe('to be resent') // an existing message is never rewritten
  })

  test('an old conversation with no valid preview still gets one', async () => {
    const dbMod = await import('../../lib/turso')
    const db = dbMod.getTursoClient()!
    const C2 = 'dm_preview_00002'
    await h.conv.POST(req('/api/conversations', 'POST', tokenA, { id: C2, participants: [A.address, B.address], createdAt: 1 }))
    await db.execute({ sql: `UPDATE conversations SET last_message = ? WHERE id = ?`, args: ['not json {{', C2] })
    expect((await post(tokenA, A.address, C2, 'fresh start', Date.now())).status).toBe(200)
    expect((await previewFor(tokenB, C2))?.content).toBe('fresh start')
  })
})

describe('a "Sent 0.1 USDC" payment card reaches the recipient', () => {
  const PAY = 'dm_payment_00001'
  const hash = '0x' + 'ab'.repeat(32)
  const card = (txHash = hash) => ({ txHash, amount: '0.1', status: 'confirmed' })

  test('a transaction the node does not show yet is not saved, and the browser is told to retry', async () => {
    await h.conv.POST(req('/api/conversations', 'POST', tokenA, { id: PAY, participants: [A.address, B.address], createdAt: 1 }))
    h.check.setPaymentLookupForTests(async () => null, { attempts: 2, delayMs: 0 })
    const res = await post(tokenA, A.address, PAY, 'Sent 0.1 USDC', Date.now(), { paymentTx: card() })
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ retry: true })
    expect(await messagesFor(tokenB, PAY)).toHaveLength(0)
  })

  test('once the transaction is visible, the same card is saved and B receives it', async () => {
    const t = Date.now()
    h.check.setPaymentLookupForTests(async () => A.address, { attempts: 2, delayMs: 0 })
    const res = await post(tokenA, A.address, PAY, 'Sent 0.1 USDC', t, { paymentTx: card() })
    expect(res.status).toBe(200)
    const forB = await messagesFor(tokenB, PAY)
    expect(forB).toHaveLength(1)
    expect(forB[0].paymentTx?.txHash).toBe(hash)
    expect(forB[0].paymentTx?.amount).toBe('0.1')
    const p = await previewFor(tokenB, PAY)
    expect(p?.paymentTx?.txHash).toBe(hash)
  })

  test('it appears after a few not-yet answers within one request', async () => {
    let calls = 0
    h.check.setPaymentLookupForTests(async () => (++calls < 3 ? null : A.address), { attempts: 3, delayMs: 0 })
    const other = '0x' + 'cd'.repeat(32)
    const res = await post(tokenA, A.address, PAY, 'Sent 0.2 USDC', Date.now() + 5000, { paymentTx: { ...card(other), amount: '0.2' } })
    expect(res.status).toBe(200)
    expect((await messagesFor(tokenB, PAY)).map((m) => m.paymentTx?.amount)).toContain('0.2')
  })

  test('authorization is unchanged: a card for someone else\'s transaction is refused with 403, not 401', async () => {
    h.check.setPaymentLookupForTests(async () => C.address, { attempts: 1, delayMs: 0 })
    const res = await post(tokenA, A.address, PAY, 'Sent 99 USDC', Date.now() + 9000, { paymentTx: card('0x' + 'ef'.repeat(32)) })
    expect(res.status).toBe(403)
    expect((await messagesFor(tokenB, PAY)).some((m) => m.paymentTx?.amount === '99')).toBe(false)
    // A bad hash is refused for good as well.
    expect((await post(tokenA, A.address, PAY, 'x', Date.now(), { paymentTx: card('0x12') })).status).toBe(403)
  })

  test('only the two people in the chat can send or read it', async () => {
    h.check.setPaymentLookupForTests(async () => C.address, { attempts: 1, delayMs: 0 })
    expect((await post(tokenC, C.address, PAY, 'Sent 1 USDC', Date.now(), { paymentTx: card('0x' + '77'.repeat(32)) })).status).toBe(404)
    expect((await h.msg.GET(req(`/api/messages?conversationId=${PAY}`, 'GET', tokenC))).status).toBe(404)
    h.check.setPaymentLookupForTests()
  })
})

describe('the payment check itself', () => {
  test('ok, mismatch and retry', async () => {
    const { checkPaymentSender } = h.check
    const hash = '0x' + '11'.repeat(32)
    const quick = { sleep: async () => {}, delayMs: 0 }
    expect(await checkPaymentSender(hash, A.address, { getSender: async () => A.address.toUpperCase().replace('0X', '0x'), ...quick })).toBe('ok')
    expect(await checkPaymentSender(hash, A.address, { getSender: async () => B.address, ...quick })).toBe('mismatch')
    expect(await checkPaymentSender(hash, A.address, { getSender: async () => null, ...quick })).toBe('retry')
    expect(await checkPaymentSender(hash, A.address, { getSender: async () => { throw new Error('node unreachable') }, ...quick })).toBe('retry')
    expect(await checkPaymentSender('0x12', A.address, { getSender: async () => A.address, ...quick })).toBe('mismatch')
    let calls = 0
    expect(await checkPaymentSender(hash, A.address, { getSender: async () => (++calls === 2 ? A.address : null), attempts: 3, ...quick })).toBe('ok')
  })
})
