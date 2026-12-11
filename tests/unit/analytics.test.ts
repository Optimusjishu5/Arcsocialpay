// Analytics against a real SQLite database: users, activity, connects, contract payments, swaps and bridges.
import { describe, expect, test, beforeAll, afterAll } from 'bun:test'
import { createClient } from '@libsql/client'
import { encodeAbiParameters, encodeEventTopics, parseAbi } from 'viem'
import { buildBuckets, bucketIndex, rangeStart } from '../../lib/analyticsRange'

const dbFile = `/tmp/socialpay-analytics-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
process.env.TURSO_DATABASE_URL = `file:${dbFile}`
process.env.TURSO_AUTH_TOKEN = 'test-token-not-a-secret'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0)
const w = (n: number) => `0x${n.toString(16).padStart(40, '0')}`

let A: typeof import('../../lib/analytics')
let db: ReturnType<typeof createClient>

const savedEnv = { url: process.env.TURSO_DATABASE_URL, token: process.env.TURSO_AUTH_TOKEN }
let T: typeof import('../../lib/turso')

beforeAll(async () => {
  // Other test files may already have opened their own database: start from this file's.
  process.env.TURSO_DATABASE_URL = `file:${dbFile}`
  process.env.TURSO_AUTH_TOKEN = 'test-token-not-a-secret'
  const t = (T = await import('../../lib/turso'))
  t.resetTursoForTests()
  A = await import('../../lib/analytics')
  A.clearAnalyticsCache()
  await t.ensureChatSchema(); await t.ensureSocialSchema(); await t.ensureTxSchema()
  db = createClient({ url: `file:${dbFile}` })
  const ins = (sql: string, args: (string | number | null)[]) => db.execute({ sql, args })
  // Wallets 1-5 appear in existing tables at different times; wallet 6 only as a default profile stub.
  await ins(`INSERT INTO conversations (id, participants, created_at) VALUES ('c1', '[]', 1)`, [])
  await ins(`INSERT INTO messages (id, conversation_id, sender_address, content, created_at) VALUES ('m1','c1',?,?,?)`, [w(1).toUpperCase().replace('0X', '0x'), 'hi', NOW - 40 * DAY])
  await ins(`INSERT INTO messages (id, conversation_id, sender_address, content, created_at) VALUES ('m2','c1',?,?,?)`, [w(2), 'hi', NOW - 3 * HOUR])
  await ins(`INSERT INTO posts (id, author_address, content, created_at) VALUES ('p1',?,?,?)`, [w(3), 'post', NOW - 5 * DAY])
  await ins(`INSERT INTO posts (id, author_address, content, created_at) VALUES ('p0',?,?,?)`, [w(3), 'older post', NOW - 20 * DAY])
  await ins(`INSERT INTO profiles (address, username, created_at) VALUES (?,?,?)`, [w(4), 'alice', NOW - 10 * DAY])
  await ins(`INSERT INTO profiles (address, username, created_at) VALUES (?,?,?)`, [w(6), w(6), NOW - 10 * DAY]) // stub named after its address
  await ins(`INSERT INTO tx_records (tx_hash, id, chain_id, direction, amount, from_address, to_address, status, timestamp, kind, symbol) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    ['0xs1', 's1', 5042, 'sent', '10', w(5), w(5), 'confirmed', NOW - 2 * DAY, 'swap', 'USDC'])
  await ins(`INSERT INTO tx_records (tx_hash, id, chain_id, direction, amount, from_address, to_address, status, timestamp, kind, symbol) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    ['0xs2', 's2', 5042, 'sent', '99', w(5), w(5), 'confirmed', NOW - 2 * DAY, 'swap', 'USDC']) // will fail the node check
  await ins(`INSERT INTO tx_records (tx_hash, id, chain_id, direction, amount, from_address, to_address, status, timestamp, kind, symbol) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    ['0xs3', 's3', 5042, 'sent', '4', w(5), w(5), 'confirmed', NOW - 20 * HOUR, 'swap', 'EURC'])
  await ins(`INSERT INTO tx_records (tx_hash, id, chain_id, direction, amount, from_address, to_address, status, timestamp, kind, symbol) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    ['0xb1', 'b1', 8453, 'sent', '25.5', w(5), w(5), 'confirmed', NOW - 20 * HOUR, 'bridge', 'USDC'])
  await ins(`INSERT INTO tx_records (tx_hash, id, chain_id, direction, amount, from_address, to_address, status, timestamp, kind, symbol) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    ['0xb2', 'b2', 8453, 'sent', '7', w(5), w(5), 'pending', NOW - 1 * DAY, 'bridge', 'USDC']) // not confirmed
})

afterAll(() => {
  // Leave the shared modules clean for the next test file.
  if (savedEnv.url === undefined) delete process.env.TURSO_DATABASE_URL; else process.env.TURSO_DATABASE_URL = savedEnv.url
  if (savedEnv.token === undefined) delete process.env.TURSO_AUTH_TOKEN; else process.env.TURSO_AUTH_TOKEN = savedEnv.token
  T.resetTursoForTests()
  A.clearAnalyticsCache()
})

describe('ranges and buckets', () => {
  test('windows start where they should', () => {
    expect(rangeStart('24h', NOW)).toBe(NOW - DAY)
    expect(rangeStart('7d', NOW)).toBe(NOW - 7 * DAY)
    expect(rangeStart('all', NOW)).toBe(0)
  })
  test('hourly for 24h, daily for 7d and 30d', () => {
    expect(buildBuckets('24h', NOW)).toMatchObject({ size: HOUR, count: 24 })
    expect(buildBuckets('7d', NOW)).toMatchObject({ size: DAY, count: 7 })
    expect(buildBuckets('30d', NOW)).toMatchObject({ size: DAY, count: 30 })
  })
  test('All picks the width from the span and keeps the newest point at now', () => {
    expect(buildBuckets('all', NOW, NOW - 36 * HOUR).size).toBe(HOUR)
    expect(buildBuckets('all', NOW, NOW - 20 * DAY).size).toBe(DAY)
    expect(buildBuckets('all', NOW, NOW - 120 * DAY).size).toBe(7 * DAY)
    const b = buildBuckets('all', NOW, NOW - 120 * DAY)
    expect(bucketIndex(b, NOW)).toBe(b.count - 1)
    expect(bucketIndex(b, NOW - 400 * DAY)).toBe(-1)
  })
})

describe('users and activity', () => {
  test('earlier wallets come from existing tables, with their earliest moment', async () => {
    const r = await A.buildReport('all', NOW, { sync: false })
    // wallets 1, 2, 3, 4 and 5 (tx record sender). Wallet 6 is only a default profile stub.
    expect(r.users.total).toBe(5)
    const first = await db.execute(`SELECT first_seen FROM analytics_wallets WHERE address = '${w(3)}'`)
    expect(Number(first.rows[0].first_seen)).toBe(NOW - 20 * DAY)
  })
  test('new users follow the range', async () => {
    expect((await A.buildReport('24h', NOW, { sync: false })).users.new).toBe(1) // wallet 2
    expect((await A.buildReport('7d', NOW, { sync: false })).users.new).toBe(2) // wallets 2 and 5
    expect((await A.buildReport('30d', NOW, { sync: false })).users.new).toBe(4)
  })
  test('daily and weekly active wallets', async () => {
    const r = await A.buildReport('7d', NOW, { sync: false })
    expect(r.users.activeDaily).toBe(2) // wallets 2 (message) and 5 (swap and bridge)
    expect(r.users.activeWeekly).toBe(3) // wallets 2, 3 (post 5 days ago) and 5 (swaps)
  })
  test('the users line only grows and ends at the total', async () => {
    const r = await A.buildReport('30d', NOW, { sync: false })
    const v = r.series.users.map((p) => p.v)
    expect(v.length).toBe(30)
    expect([...v].sort((a, b) => a - b)).toEqual(v)
    expect(v[v.length - 1]).toBe(r.users.total)
  })
})

describe('connects', () => {
  test('a sign-in makes a user and counts once per 6 hours per wallet', async () => {
    await A.recordConnect(w(9), NOW - 2 * HOUR)
    await A.recordConnect(w(9), NOW - 1 * HOUR) // too soon: not counted
    await A.recordConnect(w(9), NOW + 5 * HOUR) // far enough: counted (kept inside the window below)
    await A.recordConnect(w(10), NOW - 30 * 60_000)
    const r = await A.buildReport('7d', NOW + 6 * HOUR, { sync: false })
    expect(r.connects).toEqual({ total: 3, unique: 2 })
    expect(r.users.total).toBe(7)
    expect(r.trackedSince).toBe(NOW - 2 * HOUR)
  })
  test('bad addresses are ignored and never throw', async () => {
    await A.recordConnect('not-an-address')
    const rows = await db.execute(`SELECT COUNT(*) AS n FROM analytics_wallets`)
    expect(Number(rows.rows[0].n)).toBe(7)
  })
})

describe('contract payments', () => {
  const ABI = parseAbi([
    'event Payment(address indexed sender, address indexed recipient, uint256 amount, string memo)',
    'event Tip(address indexed sender, address indexed recipient, uint256 amount, string postId)',
  ])
  const log = (name: 'Payment' | 'Tip', sender: string, amountUsdc: number, block: number, idx: number) => ({
    address: '0x3b61FC789342B02Ae9DA3Bcece910AFaAd40bf54',
    topics: encodeEventTopics({ abi: ABI, eventName: name, args: { sender: sender as `0x${string}`, recipient: w(77) as `0x${string}` } }) as string[],
    data: encodeAbiParameters([{ type: 'uint256' }, { type: 'string' }], [BigInt(Math.round(amountUsdc * 1e6)), 'x']),
    blockNumber: block, transactionHash: `0x${block.toString(16).padStart(64, '0')}`, logIndex: idx,
  })
  const deps = (logs: ReturnType<typeof log>[], head: number, missingTimes = false) => ({
    head: async () => head,
    logs: async (lo: number, hi: number) => logs.filter((l) => l.blockNumber >= lo && l.blockNumber <= hi),
    times: async (blocks: number[]) => new Map(missingTimes ? [] : blocks.map((b) => [b, NOW - (head - b) * HOUR] as const)),
    deployBlock: 1_000, windowSize: 50,
  })

  test('payments and tips are stored once, and a second run reads only new blocks', async () => {
    const logs = [log('Payment', w(1), 10, 1010, 0), log('Payment', w(1), 2.5, 1020, 0), log('Tip', w(2), 1, 1130, 3)]
    const first = await A.syncPayments(5_000, deps(logs, 1200))
    expect(first.complete).toBe(true)
    const again = await A.syncPayments(5_000, deps(logs, 1200))
    expect(again.complete).toBe(true)
    const n = await db.execute(`SELECT COUNT(*) AS n, COUNT(DISTINCT payer) AS u, SUM(amount_raw) AS v FROM analytics_payments`)
    expect(Number(n.rows[0].n)).toBe(3)
    expect(Number(n.rows[0].u)).toBe(2)
    expect(Number(n.rows[0].v)).toBe(13_500_000)
  })
  test('the report shows count, unique payers and volume, and bars for the range', async () => {
    const r = await A.buildReport('30d', NOW, { sync: false })
    expect(r.payments).toMatchObject({ count: 3, uniquePayers: 2, volume: 13.5 })
    expect(r.series.payments.reduce((s, p) => s + p.count, 0)).toBe(3)
    expect(r.series.payments.reduce((s, p) => s + p.volume, 0)).toBeCloseTo(13.5, 6)
  })
  test('when the explorer fails mid-run the sync carries on with the nodes in the same call', async () => {
    await db.execute(`DELETE FROM analytics_state WHERE key = 'pay_cursor'`)
    let small = false
    let calls = 0
    const reader = {
      head: async () => 1_200,
      deployBlock: 1_000,
      get windowSize() { return small ? 100 : 1_000_000 },
      logs: async () => { calls++; if (!small) { small = true; throw new Error('explorer blocked') } return [] as never[] },
      times: async () => new Map<number, number>(),
    }
    const res = await A.syncPayments(5_000, reader)
    expect(res.complete).toBe(true)
    expect(calls).toBeGreaterThan(1)
  })
  test('a block time that is missing stops the run without storing a wrong date', async () => {
    const logs = [log('Payment', w(3), 4, 1300, 0)]
    const res = await A.syncPayments(5_000, deps(logs, 1400, true))
    expect(res.complete).toBe(false)
    const n = await db.execute(`SELECT COUNT(*) AS n FROM analytics_payments`)
    expect(Number(n.rows[0].n)).toBe(3)
  })
})

describe('swaps and bridges', () => {
  test('Arc swaps count only after the Arc node confirmed them; volume is USDC only', async () => {
    const before = await A.buildReport('30d', NOW, { sync: false })
    expect(before.swaps).toEqual({ count: 0, volume: 0 }) // nothing checked yet
    await A.checkNewTxRecords(15, async (hash) => ({ found: true, verified: true, status: 'success', from: hash === '0xs2' ? w(99) : w(5) }))
    const after = await A.buildReport('30d', NOW, { sync: false })
    expect(after.swaps).toEqual({ count: 2, volume: 10 }) // s1 (10 USDC) and s3 (EURC: counted, no dollar volume); s2 came from another wallet
  })
  test('bridges count confirmed records only', async () => {
    const r = await A.buildReport('30d', NOW, { sync: false })
    expect(r.bridges).toEqual({ count: 1, volume: 25.5 })
  })
  test('the range limits swaps and bridges', async () => {
    const r = await A.buildReport('24h', NOW, { sync: false })
    expect(r.swaps.count).toBe(1) // s3 only
    expect(r.bridges.count).toBe(1)
  })
})

describe('privacy and caching', () => {
  test('the report holds no wallet address', async () => {
    const r = await A.buildReport('all', NOW, { sync: false })
    expect(JSON.stringify(r)).not.toMatch(/0x[0-9a-fA-F]{40}/)
  })
  test('a report is reused for five minutes, and refresh waits 30 seconds', async () => {
    A.clearAnalyticsCache()
    const a = await A.getReport('7d', { now: NOW, sync: false })
    const b = await A.getReport('7d', { now: NOW + 4 * 60_000, sync: false })
    expect(b).toBe(a)
    const c = await A.getReport('7d', { now: NOW + 4 * 60_000, refresh: true, sync: false })
    expect(c).not.toBe(a)
    const d = await A.getReport('7d', { now: NOW + 4 * 60_000 + 10_000, refresh: true, sync: false })
    expect(d).toBe(c)
  })
})

describe('the routes', () => {
  const req = (path: string, method = 'GET', headers: Record<string, string> = {}) => new Request(`http://localhost${path}`, { method, headers })
  test('GET returns the report as plain totals, cached for the edge', async () => {
    await A.getReport('30d', { sync: false }) // the route reuses this one, so no chain read is needed here
    const route = await import('../../app/api/analytics/route')
    const res = await route.GET(req('/api/analytics?range=30d'))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('s-maxage=300')
    const body = (await res.json()) as { configured: boolean; range: string; users: { total: number } }
    expect(body.configured).toBe(true)
    expect(body.range).toBe('30d')
    expect(body.users.total).toBeGreaterThan(0)
    expect(JSON.stringify(body)).not.toMatch(/0x[0-9a-fA-F]{40}/)
  })
  test('a range that does not exist is refused', async () => {
    const route = await import('../../app/api/analytics/route')
    expect((await route.GET(req('/api/analytics?range=forever'))).status).toBe(400)
  })
  test('refresh is never cached', async () => {
    await A.getReport('7d', { sync: false })
    const route = await import('../../app/api/analytics/route')
    const res = await route.GET(req('/api/analytics?range=7d&refresh=1'))
    expect(res.headers.get('cache-control')).toBe('no-store')
  })
  test('the connect call needs a signed-in wallet', async () => {
    process.env.CHAT_SESSION_SECRET = 'unit-test-session-secret-0123456789'
    const seen = await import('../../app/api/analytics/seen/route')
    expect((await seen.POST(req('/api/analytics/seen', 'POST'))).status).toBe(401)
  })
})
