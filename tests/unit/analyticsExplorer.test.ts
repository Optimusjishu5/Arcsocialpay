import { afterEach, describe, expect, test } from 'bun:test'
import { encodeAbiParameters, encodeEventTopics, parseAbi } from 'viem'
import * as A from '../../lib/analytics'
import { decodeSocialPayLogs } from '../../src/lib/socialPayEvents'

const ABI = parseAbi([
  'event Payment(address indexed sender, address indexed recipient, uint256 amount, string memo)',
  'event Tip(address indexed sender, address indexed recipient, uint256 amount, string postId)',
])
const addr = (n: number) => `0x${n.toString(16).padStart(40, '0')}`

/** A log shaped like Arc Explorer's /addresses/<contract>/logs answer (newest first, ISO block time). */
const item = (name: 'Payment' | 'Tip', sender: number, amountUsdc: number, block: number, idx: number, tsSeconds: number) => ({
  address: { hash: '0x3b61FC789342B02Ae9DA3Bcece910AFaAd40bf54' },
  block_number: block,
  block_timestamp: new Date(tsSeconds * 1000).toISOString(),
  data: encodeAbiParameters([{ type: 'uint256' }, { type: 'string' }], [BigInt(Math.round(amountUsdc * 1e6)), 'x']),
  index: idx,
  topics: [...encodeEventTopics({ abi: ABI, eventName: name, args: { sender: addr(sender) as `0x${string}`, recipient: addr(77) as `0x${string}` } }), null],
  transaction_hash: `0x${block.toString(16).padStart(64, '0')}`,
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
afterEach(() => { A.resetExplorerState(); delete process.env.BLOCKSCOUT_API_KEY })

/** A fake explorer that pages `all` (already newest first) 50 at a time. */
function pagedExplorer(all: ReturnType<typeof item>[], calls: string[] = []) {
  return (async (url: string) => {
    calls.push(url)
    const q = new URL(url).searchParams
    const start = Number(q.get('start') ?? 0)
    const items = all.slice(start, start + 50)
    const next = start + 50 < all.length ? { start: start + 50, items_count: 50 } : null
    return json({ items, next_page_params: next })
  }) as unknown as typeof fetch
}

describe('contract payments from Arc Explorer', () => {
  test('follows the pages, decodes Payment and Tip, and takes block times from the explorer', async () => {
    const all = Array.from({ length: 120 }, (_, i) => item(i % 2 ? 'Tip' : 'Payment', (i % 4) + 1, 0.01, 35_000_000 - i, i % 3, 1_790_000_000 - i))
    const calls: string[] = []
    const deps = await A.paymentDepsWithExplorer(pagedExplorer(all, calls))
    const logs = await deps.logs(24_774_515, 36_000_000)
    expect(logs.length).toBe(120)
    expect(calls.length).toBe(3)
    const events = decodeSocialPayLogs(logs).filter((e) => e.name === 'Payment' || e.name === 'Tip')
    expect(events.length).toBe(120)
    expect(new Set(events.map((e) => e.sender)).size).toBe(4)
    const times = await deps.times([35_000_000, 34_999_900])
    expect(times.get(35_000_000)).toBe(1_790_000_000 * 1000)
    expect(times.get(34_999_900)).toBe((1_790_000_000 - 100) * 1000)
  })

  test('stops paging once the logs are older than the range', async () => {
    const all = Array.from({ length: 500 }, (_, i) => item('Payment', 1, 0.01, 35_000_000 - i * 10, 0, 1_790_000_000 - i))
    const calls: string[] = []
    const deps = await A.paymentDepsWithExplorer(pagedExplorer(all, calls))
    const logs = await deps.logs(34_999_000, 36_000_000)
    expect(logs.length).toBe(101) // blocks 35,000,000 down to 34,999,000
    expect(calls.length).toBe(3)
  })

  test('logs newer than the range are skipped, not stored twice', async () => {
    const all = [item('Payment', 1, 1, 200, 0, 1_790_000_300), item('Payment', 1, 1, 100, 0, 1_790_000_200)]
    const deps = await A.paymentDepsWithExplorer(pagedExplorer(all))
    expect((await deps.logs(50, 150)).map((l) => Number(l.blockNumber))).toEqual([100])
  })

  test('uses one huge window, so the whole history is read in a single pass', async () => {
    const deps = await A.paymentDepsWithExplorer((async () => json({ items: [], next_page_params: null })) as unknown as typeof fetch)
    expect(deps.windowSize).toBeGreaterThan(10_000_000)
  })

  test('an empty contract is an empty history, not an error', async () => {
    const deps = await A.paymentDepsWithExplorer((async () => json({ items: [], next_page_params: null })) as unknown as typeof fetch)
    expect(await deps.logs(1, 2)).toEqual([])
  })

  test('the Pro API with its key is used when BLOCKSCOUT_API_KEY is set, and the key is sent as a header only', async () => {
    process.env.BLOCKSCOUT_API_KEY = 'test-key-not-real'
    let seen: { url: string; auth: string | null } | null = null
    const f = (async (url: string, init?: RequestInit) => {
      seen = { url, auth: new Headers(init?.headers).get('authorization') }
      return json({ items: [], next_page_params: null })
    }) as unknown as typeof fetch
    const deps = await A.paymentDepsWithExplorer(f)
    await deps.logs(1, 2)
    expect(seen!.url.startsWith('https://api.blockscout.com/5042/api/v2/addresses/')).toBe(true)
    expect(seen!.url).not.toContain('test-key-not-real')
    expect(seen!.auth).toBe('Bearer test-key-not-real')
  })

  test('when the explorer fails the read fails once, then node-sized windows are used', async () => {
    const deps = await A.paymentDepsWithExplorer((async () => new Response('Just a moment...', { status: 403 })) as unknown as typeof fetch)
    await expect(deps.logs(1, 1_000_000)).rejects.toThrow('403')
    expect(deps.windowSize).toBeLessThan(100_000)
  })

  test('a non-JSON or malformed answer is a failure, never zero payments', async () => {
    const html = await A.paymentDepsWithExplorer((async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })) as unknown as typeof fetch)
    await expect(html.logs(1, 2)).rejects.toThrow()
    A.resetExplorerState()
    const bad = await A.paymentDepsWithExplorer((async () => json({ message: 'rate limited' })) as unknown as typeof fetch)
    await expect(bad.logs(1, 2)).rejects.toThrow()
  })
})
