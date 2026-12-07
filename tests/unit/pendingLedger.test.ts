import { beforeEach, describe, expect, test } from 'bun:test'
import {
  addPending, applyOptimistic, clearLedger, hasPending, listPending, pendingTotal, reconcileWithLive,
  removePending, resolvePending, subscribeLedger, type WatchDeps,
} from '../../src/lib/pendingLedger'

const A = '0x00000000000000000000000000000000000000aa'
const B = '0x00000000000000000000000000000000000000bb'
beforeEach(() => clearLedger())

describe('optimistic balance', () => {
  test('a pending send lowers the shown balance at once', () => {
    addPending({ id: '0xH1', address: A, raw: 2_500_000n, baseline: 10_000_000n })
    expect(applyOptimistic(10_000_000n, A)).toBe(7_500_000n)
    expect(applyOptimistic(10_000_000n, B)).toBe(10_000_000n) // other wallets untouched
  })

  test('rolls back when the transaction is removed (failed or dropped)', () => {
    addPending({ id: '0xH1', address: A, raw: 2_500_000n, baseline: 10_000_000n })
    expect(removePending('0xh1')).toBe(true) // case-insensitive
    expect(applyOptimistic(10_000_000n, A)).toBe(10_000_000n)
  })

  test('several pending sends add up, and the shown balance never goes below zero', () => {
    addPending({ id: '0x1', address: A, raw: 4_000_000n, baseline: 5_000_000n })
    addPending({ id: '0x2', address: A, raw: 4_000_000n, baseline: 5_000_000n })
    expect(pendingTotal(A)).toBe(8_000_000n)
    expect(applyOptimistic(5_000_000n, A)).toBe(0n)
  })

  test('a live read that already shows the lower balance stops the entry being subtracted twice', () => {
    addPending({ id: '0xH1', address: A, raw: 2_500_000n, baseline: 10_000_000n })
    reconcileWithLive(A, 10_000_000n) // chain has not changed yet
    expect(hasPending('0xh1')).toBe(true)
    reconcileWithLive(A, 7_499_000n) // chain now reflects it (amount plus gas)
    expect(hasPending('0xh1')).toBe(false)
    expect(applyOptimistic(7_499_000n, A)).toBe(7_499_000n)
  })

  test('ignores zero amounts and duplicates, and notifies subscribers', () => {
    let hits = 0
    const off = subscribeLedger(() => { hits++ })
    addPending({ id: '0x1', address: A, raw: 0n, baseline: 1n })
    expect(listPending(A).length).toBe(0)
    addPending({ id: '0x1', address: A, raw: 5n, baseline: 9n })
    addPending({ id: '0X1', address: A, raw: 5n, baseline: 9n })
    expect(listPending(A).length).toBe(1)
    removePending('0x1')
    off()
    expect(hits).toBe(2)
  })
})

describe('resolvePending', () => {
  const fast = (over: Partial<WatchDeps>): WatchDeps => ({
    getReceipt: async () => null,
    knowsTx: async () => true,
    sleep: async () => undefined,
    ...over,
  })

  test('returns success when the receipt appears', async () => {
    let n = 0
    const r = await resolvePending('0xh', fast({ getReceipt: async () => (++n < 3 ? null : { status: 'success', blockNumber: 12n }) }))
    expect(r).toEqual({ outcome: 'success', blockNumber: 12n })
  })

  test('returns reverted for a failed transaction', async () => {
    const r = await resolvePending('0xh', fast({ getReceipt: async () => ({ status: 'reverted' }) }))
    expect(r.outcome).toBe('reverted')
  })

  test('a network error is retried, not treated as a failure', async () => {
    let n = 0
    const r = await resolvePending('0xh', fast({ getReceipt: async () => { if (++n < 3) throw new Error('rpc down'); return { status: 'success' } } }))
    expect(r.outcome).toBe('success')
  })

  test('a transaction the network no longer knows is reported dropped', async () => {
    let t = 0
    const r = await resolvePending('0xh', fast({ now: () => (t += 60_000), knowsTx: async () => false }))
    expect(r.outcome).toBe('dropped')
  })

  test('a transaction that is still known is kept pending until we give up', async () => {
    let t = 0
    const r = await resolvePending('0xh', fast({ now: () => (t += 100_000), knowsTx: async () => true }))
    expect(r.outcome).toBe('timeout')
  })
})
