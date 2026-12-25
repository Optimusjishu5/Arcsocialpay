// Payment history against the real API route handler and a real SQLite database.
// Records use another chain id, so no network call to the Arc node is needed.
import { describe, expect, test, beforeAll } from 'bun:test'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'

const dbFile = `/tmp/socialpay-tx-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
process.env.TURSO_DATABASE_URL = `file:${dbFile}`
process.env.TURSO_AUTH_TOKEN = 'test-token-not-a-secret'
process.env.CHAT_SESSION_SECRET = 'unit-test-session-secret-0123456789'

const A = privateKeyToAccount(generatePrivateKey())
const B = privateKeyToAccount(generatePrivateKey())
const C = privateKeyToAccount(generatePrivateKey())
const lc = (a: string) => a.toLowerCase()

type Handlers = {
  tx: typeof import('../../app/api/tx-history/route')
  sess: typeof import('../../lib/session')
  turso: typeof import('../../lib/turso')
}
let h: Handlers
let tokenA = ''
let tokenB = ''
let tokenC = ''

const req = (method: string, token?: string, body?: unknown, query = '') =>
  new Request(`http://localhost/api/tx-history${query}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

let n = 0
const hash = () => `0x${(Date.now() + ++n).toString(16).padStart(64, 'a')}`
const record = (txHash: string, from: string, to: string, extra: Record<string, unknown> = {}) => ({
  id: `r${n}`, txHash, chainId: 1, direction: 'sent', amount: '5.00', fromAddress: from, toAddress: to, status: 'confirmed', timestamp: Date.now(), ...extra,
})
const history = async (token: string, query = '') => ((await (await h.tx.GET(req('GET', token, undefined, query))).json()) as { records: { txHash: string; note?: string; fromAddress: string }[] }).records

beforeAll(async () => {
  h = {
    tx: await import('../../app/api/tx-history/route'),
    sess: await import('../../lib/session'),
    turso: await import('../../lib/turso'),
  }
  h.turso.resetTursoForTests()
  tokenA = h.sess.mintSession(A.address)!.token
  tokenB = h.sess.mintSession(B.address)!.token
  tokenC = h.sess.mintSession(C.address)!.token
})

describe('no session: 401', () => {
  test('nobody can read or write payment history without signing in', async () => {
    const t = hash()
    expect((await h.tx.GET(req('GET', undefined, undefined, `?address=${A.address}`))).status).toBe(401)
    expect((await h.tx.GET(req('GET', 'v1.abc.def', undefined, `?address=${A.address}`))).status).toBe(401)
    expect((await h.tx.POST(req('POST', undefined, record(t, A.address, B.address)))).status).toBe(401)
    expect((await h.tx.POST(req('POST', 'v1.abc.def', record(t, A.address, B.address)))).status).toBe(401)
    expect(await history(tokenA)).toHaveLength(0)
  })
})

describe('your own history', () => {
  test('a wallet saves payments it is part of, and both sides see them', async () => {
    const t = hash()
    expect((await h.tx.POST(req('POST', tokenA, record(t, A.address, B.address)))).status).toBe(200)
    expect((await history(tokenA)).map((r) => r.txHash)).toContain(t)
    expect((await history(tokenB)).map((r) => r.txHash)).toContain(t)
    expect((await history(tokenC)).map((r) => r.txHash)).not.toContain(t)
  })

  test("another wallet's history cannot be asked for: the session decides", async () => {
    const t = hash()
    await h.tx.POST(req('POST', tokenA, record(t, A.address, B.address)))
    expect((await h.tx.GET(req('GET', tokenC, undefined, `?address=${A.address}`))).status).toBe(403)
    // Without the address, or with your own, you get your own list only.
    expect((await history(tokenC)).map((r) => r.txHash)).not.toContain(t)
    expect((await history(tokenC, `?address=${C.address}`)).map((r) => r.txHash)).not.toContain(t)
  })

  test('the receiver can save a payment they received', async () => {
    const t = hash()
    expect((await h.tx.POST(req('POST', tokenB, record(t, A.address, B.address, { direction: 'received' })))).status).toBe(200)
    expect((await history(tokenB)).map((r) => r.txHash)).toContain(t)
  })

  test('a status change by a wallet in the payment is saved', async () => {
    const t = hash()
    await h.tx.POST(req('POST', tokenA, record(t, A.address, B.address, { status: 'pending' })))
    await h.tx.POST(req('POST', tokenA, record(t, A.address, B.address, { status: 'confirmed', note: 'dinner' })))
    const mine = (await history(tokenA)).find((r) => r.txHash === t)
    expect(mine?.note).toBe('dinner')
  })
})

describe("another wallet's records: 403", () => {
  test('you cannot save a payment between two other wallets', async () => {
    const t = hash()
    expect((await h.tx.POST(req('POST', tokenC, record(t, A.address, B.address)))).status).toBe(403)
    expect((await history(tokenA)).map((r) => r.txHash)).not.toContain(t)
  })

  test('you cannot change a saved payment by sending the same hash', async () => {
    const t = hash()
    await h.tx.POST(req('POST', tokenA, record(t, A.address, B.address, { note: 'original' })))
    // C names themself as a party, but the saved record belongs to A and B.
    expect((await h.tx.POST(req('POST', tokenC, record(t, C.address, A.address, { note: 'forged', amount: '9999' })))).status).toBe(403)
    const mine = (await history(tokenA)).find((r) => r.txHash === t)
    expect(mine?.note).toBe('original')
    expect(mine?.fromAddress).toBe(A.address)
    expect((await history(tokenC)).map((r) => r.txHash)).not.toContain(t)
  })
})

describe('input rules and limits', () => {
  test('bad hashes, statuses and sizes are refused', async () => {
    expect((await h.tx.POST(req('POST', tokenA, record('0x1234', A.address, B.address)))).status).toBe(400)
    expect((await h.tx.POST(req('POST', tokenA, record(hash(), A.address, B.address, { status: 'done!' })))).status).toBe(400)
    expect((await h.tx.POST(req('POST', tokenA, record(hash(), A.address, B.address, { note: 'x'.repeat(501) })))).status).toBe(400)
    expect((await h.tx.POST(req('POST', tokenA, record(hash(), A.address, B.address, { amount: 'x'.repeat(65) })))).status).toBe(400)
  })

  test('a wallet that saves too fast gets 429', async () => {
    const D = privateKeyToAccount(generatePrivateKey())
    const tokenD = h.sess.mintSession(D.address)!.token
    let limited: Response | null = null
    for (let i = 0; i < 130 && !limited; i++) {
      const r = await h.tx.POST(req('POST', tokenD, record(hash(), D.address, B.address)))
      if (r.status === 429) limited = r
      else expect(r.status).toBe(200)
    }
    expect(limited).not.toBeNull()
    expect(lc(D.address)).toBeTruthy()
  })
})
