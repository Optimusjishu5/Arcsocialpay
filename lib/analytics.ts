// SocialPay's own numbers for the Analytics page: users, activity, connects, contract payments, swaps
// and bridges. Everything is read from SocialPay's database or the ArcSocialPay contract's logs.
// The result holds totals and chart points only, never a wallet address.
import { getTursoClient, ensureChatSchema, ensureSocialSchema, ensureTxSchema, isTursoConfigured } from './turso'
import { buildBuckets, bucketIndex, bucketTime, rangeStart, type Range } from './analyticsRange'

export { isTursoConfigured }

const DAY = 86_400_000
const CONNECT_GAP_MS = 6 * 3_600_000
const USDC = 1e6

let schemaReady = false

/** Creates the Analytics tables and, once, fills in earlier wallets from what the app already stores. */
export async function ensureAnalyticsSchema(): Promise<boolean> {
  const db = getTursoClient()
  if (!db) return false
  if (schemaReady) return true
  await ensureChatSchema()
  await ensureSocialSchema()
  await ensureTxSchema()
  await db.batch([
    `CREATE TABLE IF NOT EXISTS analytics_wallets (address TEXT PRIMARY KEY, first_seen INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS analytics_connects (id INTEGER PRIMARY KEY AUTOINCREMENT, address TEXT NOT NULL, at INTEGER NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS idx_analytics_connects_at ON analytics_connects(at)`,
    `CREATE INDEX IF NOT EXISTS idx_analytics_connects_addr ON analytics_connects(address, at)`,
    `CREATE TABLE IF NOT EXISTS analytics_payments (
      tx_hash TEXT NOT NULL, log_index INTEGER NOT NULL, block_number INTEGER NOT NULL, ts INTEGER NOT NULL,
      payer TEXT NOT NULL, amount_raw INTEGER NOT NULL, kind TEXT NOT NULL,
      PRIMARY KEY (tx_hash, log_index)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_analytics_payments_ts ON analytics_payments(ts)`,
    `CREATE TABLE IF NOT EXISTS analytics_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS analytics_checked (tx_hash TEXT PRIMARY KEY, ok INTEGER NOT NULL, checked_at INTEGER NOT NULL)`,
  ])
  const done = await db.execute(`SELECT value FROM analytics_state WHERE key = 'wallets_backfilled'`)
  if (!done.rows[0]) {
    // Earlier wallets: the earliest moment each one shows up in chat, posts, comments, follows, payments or a named profile.
    await db.execute(`
      INSERT INTO analytics_wallets (address, first_seen)
      SELECT a, MIN(t) FROM (
        SELECT lower(sender_address) AS a, created_at AS t FROM messages
        UNION ALL SELECT lower(author_address), created_at FROM posts
        UNION ALL SELECT lower(author_address), created_at FROM comments
        UNION ALL SELECT lower(follower), created_at FROM follows
        UNION ALL SELECT lower(from_address), timestamp FROM tx_records
        UNION ALL SELECT lower(address), created_at FROM profiles WHERE username != '' AND username NOT LIKE '0x%'
      ) WHERE a LIKE '0x%' AND length(a) = 42 AND t > 0
      GROUP BY a
      ON CONFLICT(address) DO UPDATE SET first_seen = MIN(analytics_wallets.first_seen, excluded.first_seen)`)
    await db.execute(`INSERT OR REPLACE INTO analytics_state (key, value) VALUES ('wallets_backfilled', '1')`)
  }
  schemaReady = true
  return true
}

/**
 * A wallet connected: it becomes a user if it was not one, and the connect is counted unless this
 * wallet already has one in the last 6 hours. Never throws, so it cannot get in the way of signing in.
 */
export async function recordConnect(address: string, now = Date.now()): Promise<void> {
  try {
    const db = getTursoClient()
    if (!db || !/^0x[0-9a-fA-F]{40}$/.test(address) || !(await ensureAnalyticsSchema())) return
    const a = address.toLowerCase()
    await db.execute({ sql: `INSERT OR IGNORE INTO analytics_wallets (address, first_seen) VALUES (?, ?)`, args: [a, now] })
    const last = await db.execute({ sql: `SELECT MAX(at) AS at FROM analytics_connects WHERE address = ?`, args: [a] })
    const at = Number(last.rows[0]?.at ?? 0)
    if (!at || now - at >= CONNECT_GAP_MS) {
      await db.execute({ sql: `INSERT INTO analytics_connects (address, at) VALUES (?, ?)`, args: [a, now] })
    }
  } catch {
    /* analytics must never break sign-in */
  }
}

// ── Contract payments ─────────────────────────────────────────────────────

type RawLogList = import('../src/lib/socialPayEvents').RawLog[]

export interface PaymentSyncDeps {
  head: () => Promise<number>
  logs: (from: number, to: number) => Promise<import('../src/lib/socialPayEvents').RawLog[]>
  times: (blocks: number[]) => Promise<Map<number, number>>
  deployBlock: number
  windowSize: number
}

const EXPLORER_PUBLIC = 'https://explorer.arc.io/api/v2'
const EXPLORER_PRO = 'https://api.blockscout.com/5042/api/v2'
const EXPLORER_MAX_PAGES = 200

interface ExplorerLogItem {
  block_number?: number
  block_timestamp?: string
  data?: string
  index?: number
  topics?: (string | null)[]
  transaction_hash?: string
  tx_hash?: string
  address?: { hash?: string }
}
interface ExplorerLogPage { items?: ExplorerLogItem[]; next_page_params?: Record<string, string | number | null> | null }

/** One page of the contract's logs, newest first, from Arc Explorer (Blockscout v2). With BLOCKSCOUT_API_KEY the Pro API is used, which servers are not bot-checked on. */
async function explorerPage(address: string, cursor: Record<string, string | number | null> | null, fetchImpl: typeof fetch): Promise<ExplorerLogPage> {
  const key = process.env.BLOCKSCOUT_API_KEY?.trim()
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(cursor ?? {})) if (v !== null && v !== undefined) params.set(k, String(v))
  const qs = params.toString()
  const res = await fetchImpl(`${key ? EXPLORER_PRO : EXPLORER_PUBLIC}/addresses/${address}/logs${qs ? `?${qs}` : ''}`, {
    signal: AbortSignal.timeout(10_000),
    headers: key ? { authorization: `Bearer ${key}`, accept: 'application/json' } : { accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`Explorer answered ${res.status}`)
  if (!(res.headers.get('content-type') ?? '').includes('json')) throw new Error('Explorer did not answer with JSON')
  const body = (await res.json()) as ExplorerLogPage
  if (!body || !Array.isArray(body.items)) throw new Error('Explorer returned no log list')
  return body
}

let explorerDownUntil = 0
/** For tests: forget that the explorer was recently unreachable. */
export function resetExplorerState() { explorerDownUntil = 0 }

/** Reads the contract's logs and block times from Arc Explorer in one pass; falls back to the Arc nodes when it cannot be reached. */
export async function paymentDepsWithExplorer(fetchImpl: typeof fetch = fetch): Promise<PaymentSyncDeps> {
  const rpc = await import('../src/server/arcRpc')
  const ev = await import('../src/lib/socialPayEvents')
  const { SOCIAL_PAY_ADDRESS } = await import('../src/contracts/arcSocialPay')
  const times = new Map<number, number>()
  const rpcWindow = Number(rpc.RPC_LOG_WINDOW)
  let useRpc = Date.now() < explorerDownUntil
  const deps: PaymentSyncDeps = {
    head: rpc.headBlock,
    deployBlock: ev.SOCIAL_PAY_DEPLOY_BLOCK,
    get windowSize() { return useRpc ? rpcWindow : 50_000_000 },
    logs: async (from, to) => {
      if (useRpc) return rpc.rpcSocialPayLogs(from, to)
      try {
        const out: RawLogList = []
        let cursor: Record<string, string | number | null> | null = null
        let done = false
        for (let page = 1; !done; page++) {
          if (page > EXPLORER_MAX_PAGES) throw new Error('Too many logs for one read')
          const body: ExplorerLogPage = await explorerPage(SOCIAL_PAY_ADDRESS, cursor, fetchImpl)
          for (const it of body.items ?? []) {
            const bn = it.block_number
            if (typeof bn !== 'number') continue
            if (bn < from) { done = true; break } // newest first: everything after this is older than the range
            if (bn > to) continue
            const ts = it.block_timestamp ? Date.parse(it.block_timestamp) : NaN
            if (Number.isFinite(ts)) times.set(bn, ts)
            out.push({
              address: it.address?.hash ?? SOCIAL_PAY_ADDRESS,
              topics: (it.topics ?? []).filter((t): t is string => typeof t === 'string'),
              data: it.data ?? '0x',
              blockNumber: bn,
              transactionHash: it.transaction_hash ?? it.tx_hash,
              logIndex: it.index,
            })
          }
          if (!body.next_page_params) break
          cursor = body.next_page_params
        }
        return out
      } catch (e) {
        // Use the nodes for the next minute; this read fails so the loop retries with node-sized windows.
        useRpc = true
        explorerDownUntil = Date.now() + 60_000
        throw e
      }
    },
    times: async (blocks) => {
      const out = new Map<number, number>()
      const missing: number[] = []
      for (const b of blocks) { const t = times.get(b); if (t !== undefined) out.set(b, t); else missing.push(b) }
      if (missing.length) for (const [b, t] of await rpc.blockTimestamps(missing)) out.set(b, t)
      return out
    },
  }
  return deps
}

async function defaultDeps(): Promise<PaymentSyncDeps> {
  return paymentDepsWithExplorer()
}

/**
 * Reads the contract's Payment and Tip logs forward from where the last read stopped, until the chain
 * head or the time budget. The first run walks the whole history in several calls; after that only new
 * blocks are read. Returns whether everything up to the head has been read.
 */
export async function syncPayments(budgetMs = 8_000, deps?: PaymentSyncDeps): Promise<{ complete: boolean }> {
  const db = getTursoClient()
  if (!db) return { complete: false }
  await ensureAnalyticsSchema()
  const d = deps ?? (await defaultDeps())
  const { decodeSocialPayLogs } = await import('../src/lib/socialPayEvents')
  const started = Date.now()
  const head = await d.head()
  const row = await db.execute(`SELECT value FROM analytics_state WHERE key = 'pay_cursor'`)
  let cursor = row.rows[0] ? Number(row.rows[0].value) : d.deployBlock
  if (!Number.isFinite(cursor) || cursor < d.deployBlock) cursor = d.deployBlock

  while (cursor <= head && Date.now() - started < budgetMs) {
    const windows: [number, number][] = []
    const sizeUsed = d.windowSize
    for (let i = 0, lo = cursor; i < 3 && lo <= head; i++) {
      const hi = Math.min(head, lo + sizeUsed - 1)
      windows.push([lo, hi])
      lo = hi + 1
    }
    const parts = await Promise.allSettled(windows.map(([lo, hi]) => d.logs(lo, hi)))
    // Keep the windows read in order up to the first failure, so no block is skipped.
    let ok = 0
    while (ok < parts.length && parts[ok].status === 'fulfilled') ok++
    // The explorer failed and the reader switched to the nodes: carry on at once with node-sized windows.
    if (ok === 0) { if (d.windowSize !== sizeUsed) continue; break }
    const raw = parts.slice(0, ok).flatMap((p) => (p as PromiseFulfilledResult<RawLogList>).value)
    const events = decodeSocialPayLogs(raw).filter((e) => (e.name === 'Payment' || e.name === 'Tip') && e.sender && e.amountUsdc)
    if (events.length) {
      const times = await d.times([...new Set(events.map((e) => e.blockNumber))])
      const stmts = events.flatMap((e) => {
        const ts = times.get(e.blockNumber)
        // A block time the node did not answer for is left for the next run, so the chart never gets a wrong date.
        if (ts === undefined) return []
        const raw6 = Math.round(Number(e.amountUsdc) * USDC)
        return [{
          sql: `INSERT OR IGNORE INTO analytics_payments (tx_hash, log_index, block_number, ts, payer, amount_raw, kind) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [e.txHash, e.logIndex, e.blockNumber, ts, (e.sender as string).toLowerCase(), raw6, e.name],
        }]
      })
      if (stmts.length < events.length) break // some block times missing: stop here and retry from this cursor
      if (stmts.length) await db.batch(stmts)
    }
    cursor = windows[ok - 1][1] + 1
    await db.execute({
      sql: `INSERT INTO analytics_state (key, value) VALUES ('pay_cursor', ?) ON CONFLICT(key) DO UPDATE SET value = CASE WHEN CAST(excluded.value AS INTEGER) > CAST(analytics_state.value AS INTEGER) THEN excluded.value ELSE analytics_state.value END`,
      args: [String(cursor)],
    })
    if (ok < windows.length) break
  }
  return { complete: cursor > head }
}

// ── Swaps and bridges ─────────────────────────────────────────────────────

/** Re-checks new swap and bridge records that sit on Arc against the Arc node (exists, succeeded, sent by that wallet). */
export async function checkNewTxRecords(limit = 15, verify?: (hash: string) => Promise<{ found: boolean; verified?: boolean; status?: string; from?: string } | null>): Promise<void> {
  const db = getTursoClient()
  if (!db) return
  await ensureAnalyticsSchema()
  const rs = await db.execute({
    sql: `SELECT t.tx_hash, t.from_address FROM tx_records t
          LEFT JOIN analytics_checked c ON c.tx_hash = t.tx_hash
          WHERE t.kind IN ('swap', 'bridge') AND t.status = 'confirmed' AND t.chain_id = 5042 AND c.tx_hash IS NULL
          LIMIT ?`,
    args: [limit],
  })
  if (!rs.rows.length) return
  const check = verify ?? (async (h: string) => (await import('../src/server/arcRpc')).verifyTransaction(h).catch(() => null))
  for (const r of rs.rows) {
    const hash = String(r.tx_hash)
    const res = await check(hash)
    if (!res) continue // node not reachable: try again next time
    const ok = !!res.found && res.verified !== false && res.status === 'success' && String(res.from ?? '').toLowerCase() === String(r.from_address ?? '').toLowerCase()
    await db.execute({ sql: `INSERT OR REPLACE INTO analytics_checked (tx_hash, ok, checked_at) VALUES (?, ?, ?)`, args: [hash, ok ? 1 : 0, Date.now()] })
  }
}

// ── The report ────────────────────────────────────────────────────────────

export interface AnalyticsReport {
  configured: boolean
  range: Range
  generatedAt: number
  /** First moment sign-ins were tracked, or null before the first one. */
  trackedSince: number | null
  users: { total: number; new: number; activeDaily: number; activeWeekly: number }
  connects: { total: number; unique: number }
  payments: { count: number; uniquePayers: number; volume: number; historyComplete: boolean }
  swaps: { count: number; volume: number }
  bridges: { count: number; volume: number }
  series: {
    users: { t: number; v: number }[]
    payments: { t: number; count: number; volume: number }[]
  }
  notes: string[]
}

const num = (v: unknown) => Number(v ?? 0) || 0
const usd = (n: number) => Math.round(n * 100) / 100

export async function buildReport(range: Range, now = Date.now(), opts: { sync?: boolean } = {}): Promise<AnalyticsReport> {
  const db = getTursoClient()
  const empty: AnalyticsReport = {
    configured: false, range, generatedAt: now, trackedSince: null,
    users: { total: 0, new: 0, activeDaily: 0, activeWeekly: 0 }, connects: { total: 0, unique: 0 },
    payments: { count: 0, uniquePayers: 0, volume: 0, historyComplete: false },
    swaps: { count: 0, volume: 0 }, bridges: { count: 0, volume: 0 }, series: { users: [], payments: [] }, notes: [],
  }
  if (!db || !(await ensureAnalyticsSchema())) return empty
  const notes: string[] = []
  let historyComplete = false
  if (opts.sync !== false) {
    try { historyComplete = (await syncPayments()).complete } catch { notes.push('The Arc node was busy, so contract payments may be a little behind.') }
    await checkNewTxRecords().catch(() => undefined)
  } else {
    const c = await db.execute(`SELECT value FROM analytics_state WHERE key = 'pay_cursor'`)
    historyComplete = !!c.rows[0]
  }
  if (!historyComplete) notes.push('Contract history is still being read, so payment totals are partial and will grow.')

  const from = rangeStart(range, now)
  const q = async (sql: string, args: (string | number)[] = []) => (await db.execute({ sql, args })).rows[0] ?? {}

  const totalUsers = num((await q(`SELECT COUNT(*) AS n FROM analytics_wallets`)).n)
  const newUsers = range === 'all' ? totalUsers : num((await q(`SELECT COUNT(*) AS n FROM analytics_wallets WHERE first_seen >= ?`, [from])).n)

  // Active wallets: anyone with a recorded action since the cutoff.
  const activeSql = `SELECT COUNT(DISTINCT a) AS n FROM (
      SELECT lower(sender_address) AS a, created_at AS t FROM messages
      UNION ALL SELECT lower(author_address), created_at FROM posts
      UNION ALL SELECT lower(author_address), created_at FROM comments
      UNION ALL SELECT lower(follower), created_at FROM follows
      UNION ALL SELECT lower(from_address), timestamp FROM tx_records
      UNION ALL SELECT address, created_at FROM message_reactions
      UNION ALL SELECT address, at FROM analytics_connects
      UNION ALL SELECT payer, ts FROM analytics_payments
    ) WHERE t >= ? AND a LIKE '0x%' AND length(a) = 42`
  const activeDaily = num((await q(activeSql, [now - DAY])).n)
  const activeWeekly = num((await q(activeSql, [now - 7 * DAY])).n)

  const conn = await q(`SELECT COUNT(*) AS n, COUNT(DISTINCT address) AS u, MIN(at) AS first FROM analytics_connects WHERE at >= ?`, [from])
  const trackedSince = num((await q(`SELECT MIN(at) AS first FROM analytics_connects`)).first) || null

  const pay = await q(`SELECT COUNT(*) AS n, COUNT(DISTINCT payer) AS u, COALESCE(SUM(amount_raw), 0) AS v FROM analytics_payments WHERE ts >= ?`, [from])

  // Arc records count only after the Arc node confirmed them; records on other networks are counted as reported.
  const txStat = async (kind: 'swap' | 'bridge') => {
    const r = await q(
      `SELECT COUNT(*) AS n,
              COALESCE(SUM(CASE WHEN upper(COALESCE(t.symbol, 'USDC')) = 'USDC' THEN CAST(t.amount AS REAL) ELSE 0 END), 0) AS v
       FROM tx_records t LEFT JOIN analytics_checked c ON c.tx_hash = t.tx_hash
       WHERE t.kind = ? AND t.status = 'confirmed' AND t.timestamp >= ? AND (t.chain_id != 5042 OR c.ok = 1)`,
      [kind, from],
    )
    return { count: num(r.n), volume: usd(num(r.v)) }
  }
  const swaps = await txStat('swap')
  const bridges = await txStat('bridge')

  // Chart points.
  const firstTs = Math.min(
    ...[num((await q(`SELECT MIN(first_seen) AS t FROM analytics_wallets`)).t), num((await q(`SELECT MIN(ts) AS t FROM analytics_payments`)).t)].filter((x) => x > 0),
    now,
  )
  const buckets = buildBuckets(range, now, firstTs)
  const before = num((await q(`SELECT COUNT(*) AS n FROM analytics_wallets WHERE first_seen < ?`, [buckets.start])).n)
  const joined = new Array<number>(buckets.count).fill(0)
  for (const r of (await db.execute({ sql: `SELECT first_seen FROM analytics_wallets WHERE first_seen >= ?`, args: [buckets.start] })).rows) {
    const i = bucketIndex(buckets, num(r.first_seen))
    if (i >= 0) joined[i]++
  }
  let running = before
  const usersSeries = joined.map((n, i) => { running += n; return { t: bucketTime(buckets, i), v: running } })

  const payCount = new Array<number>(buckets.count).fill(0)
  const payVol = new Array<number>(buckets.count).fill(0)
  for (const r of (await db.execute({ sql: `SELECT ts, amount_raw FROM analytics_payments WHERE ts >= ?`, args: [buckets.start] })).rows) {
    const i = bucketIndex(buckets, num(r.ts))
    if (i >= 0) { payCount[i]++; payVol[i] += num(r.amount_raw) / USDC }
  }
  const paymentsSeries = payCount.map((c, i) => ({ t: bucketTime(buckets, i), count: c, volume: usd(payVol[i]) }))

  return {
    configured: true, range, generatedAt: now, trackedSince,
    users: { total: totalUsers, new: newUsers, activeDaily, activeWeekly },
    connects: { total: num(conn.n), unique: num(conn.u) },
    payments: { count: num(pay.n), uniquePayers: num(pay.u), volume: usd(num(pay.v) / USDC), historyComplete },
    swaps, bridges,
    series: { users: usersSeries, payments: paymentsSeries },
    notes,
  }
}

// ── Cache ─────────────────────────────────────────────────────────────────

const CACHE_MS = 5 * 60_000
const MIN_REFRESH_MS = 30_000
const cache = new Map<Range, { at: number; report: AnalyticsReport }>()
const inflight = new Map<Range, Promise<AnalyticsReport>>()

/** The report for a range, reused for 5 minutes. `refresh` recomputes, but not more than once every 30 seconds. */
export async function getReport(range: Range, opts: { refresh?: boolean; now?: number; sync?: boolean } = {}): Promise<AnalyticsReport> {
  const now = opts.now ?? Date.now()
  const hit = cache.get(range)
  if (hit && (now - hit.at < (opts.refresh ? MIN_REFRESH_MS : CACHE_MS))) return hit.report
  const running = inflight.get(range)
  if (running) return running
  const p = buildReport(range, now, { sync: opts.sync }).then((report) => { cache.set(range, { at: now, report }); return report }).finally(() => inflight.delete(range))
  inflight.set(range, p)
  return p
}

export function clearAnalyticsCache() { cache.clear(); inflight.clear(); schemaReady = false }
