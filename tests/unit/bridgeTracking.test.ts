import { describe, expect, test } from 'bun:test'
import { bridgeRefOf, checkBridge, checkIntervalMs, followable, FOLLOW_MAX_MS, type BridgeDeps } from '../../src/lib/bridgeTracking'
import type { TxRecord } from '../../src/types/index'

const ME = '0x1111111111111111111111111111111111111111'
const rec = (over: Partial<TxRecord> = {}): TxRecord => ({
  id: 'a', txHash: '0xa6c8000000000000000000000000000000000000000000000000000000aa89', chainId: 8453, direction: 'sent', amount: '0.497298',
  fromAddress: ME, toAddress: ME, status: 'processing', timestamp: 1_000_000, kind: 'bridge', symbol: 'USDC',
  summary: '0.497298 USDC from Base to Arc via Across', ...over,
})
const deps = (reply: Record<string, unknown> | Error, fill: boolean | null = true): BridgeDeps & { urls: string[] } => {
  const urls: string[] = []
  return { urls, getJson: async (u) => { urls.push(u); if (reply instanceof Error) throw reply; return reply }, verifyFill: async () => fill }
}

describe('which bridges are followed', () => {
  test('the Base to Arc transfer via Across is picked up, with the Base chain as its source', () => {
    expect(bridgeRefOf(rec())).toEqual({ provider: 'Across', fromChainId: 8453, statusPath: undefined })
  })
  test('LI.FI and Relay records are recognised, and Circle or Sui bridges are left to their own screens', () => {
    expect(bridgeRefOf(rec({ summary: '1 USDC from Base to Arc via LI.FI' }))?.provider).toBe('LI.FI')
    expect(bridgeRefOf(rec({ summary: '1 USDC from Base to Arc via Relay', statusPath: '/intents/status/v3?requestId=0x1' }))?.provider).toBe('Relay')
    expect(bridgeRefOf(rec({ summary: '1 USDC from Base to Arc via Circle' }))).toBeNull()
  })
  test('only this wallet\'s sent bridges that are still processing', () => {
    const now = 1_000_000 + 60_000
    const list = [rec(), rec({ id: 'b', status: 'confirmed' }), rec({ id: 'c', fromAddress: '0x2222222222222222222222222222222222222222' }), rec({ id: 'd', kind: 'payment' }), rec({ id: 'e', direction: 'received' })]
    expect(followable(list, ME.toUpperCase().replace('0X', '0x'), now).map((t) => t.id)).toEqual(['a'])
  })
  test('a transfer older than a week is not followed forever', () => {
    expect(followable([rec()], ME, 1_000_000 + FOLLOW_MAX_MS + 1)).toHaveLength(0)
  })
  test('checks get less frequent as a transfer ages', () => {
    expect(checkIntervalMs(60_000)).toBe(15_000)
    expect(checkIntervalMs(30 * 60_000)).toBe(60_000)
    expect(checkIntervalMs(3 * 3_600_000)).toBe(300_000)
  })
})

describe('Across', () => {
  const ref = { provider: 'Across', fromChainId: 8453 } as const
  const hash = '0xabc'
  test('filled, and the fill is visible on Arc: completed', async () => {
    const d = deps({ status: 'filled', fillTxnRef: '0xfill', destinationChainId: 5042 })
    expect(await checkBridge(ref, hash, d)).toBe('done')
    expect(d.urls[0]).toContain('originChainId=8453')
    expect(d.urls[0]).toContain('depositTxnRef=0xabc')
  })
  test('filled but the fill is not visible on Arc yet: still processing, checked again soon', async () => {
    expect(await checkBridge(ref, hash, deps({ status: 'filled', fillTxnRef: '0xfill', destinationChainId: 5042 }, null))).toBe('pending')
  })
  test('filled and the fill reverted on Arc: not completed', async () => {
    expect(await checkBridge(ref, hash, deps({ status: 'filled', fillTxnRef: '0xfill', destinationChainId: 5042 }, false))).toBe('pending')
  })
  test('pending stays pending, expired and refunded fail', async () => {
    expect(await checkBridge(ref, hash, deps({ status: 'pending' }))).toBe('pending')
    expect(await checkBridge(ref, hash, deps({ status: 'expired' }))).toBe('failed')
    expect(await checkBridge(ref, hash, deps({ status: 'refunded' }))).toBe('failed')
  })
  test('an unreachable or unindexed router never completes or fails a transfer by mistake', async () => {
    expect(await checkBridge(ref, hash, deps(new Error('Request failed (404)')))).toBe('pending')
  })
})

describe('LI.FI and Relay', () => {
  test('LI.FI DONE completes and FAILED fails', async () => {
    const ref = { provider: 'LI.FI', fromChainId: 8453 } as const
    expect(await checkBridge(ref, '0x1', deps({ status: 'DONE' }))).toBe('done')
    expect(await checkBridge(ref, '0x1', deps({ status: 'FAILED' }))).toBe('failed')
    expect(await checkBridge(ref, '0x1', deps({ status: 'PENDING' }))).toBe('pending')
  })
  test('Relay needs its status path, and uses success, failure and refund', async () => {
    const withPath = { provider: 'Relay', fromChainId: 8453, statusPath: '/intents/status/v3?requestId=0x9' } as const
    expect(await checkBridge({ provider: 'Relay', fromChainId: 8453 }, '0x1', deps({ status: 'success' }))).toBe('pending')
    expect(await checkBridge(withPath, '0x1', deps({ status: 'success' }))).toBe('done')
    expect(await checkBridge(withPath, '0x1', deps({ status: 'refund' }))).toBe('failed')
    expect(await checkBridge({ ...withPath, statusPath: 'https://evil.example/x' }, '0x1', deps({ status: 'success' }))).toBe('pending')
  })
})
