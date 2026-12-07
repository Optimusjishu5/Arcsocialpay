import { afterEach, describe, expect, test } from 'bun:test'
import { getLiveStatus, isLive, onChainEvent, startArcLive, type LiveEvent } from '../../src/lib/arcLive'

const ME = '0x00000000000000000000000000000000000000aa'
const TOKENS = ['0x3600000000000000000000000000000000000000']
const SP = '0x3b61FC789342B02Ae9DA3Bcece910AFaAd40bf54'
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

class FakeSocket {
  static all: FakeSocket[] = []
  sent: { id: number; method: string; params: unknown[] }[] = []
  closed = false
  onopen: (() => void) | null = null
  onmessage: ((m: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  constructor(public url: string) { FakeSocket.all.push(this); queueMicrotask(() => this.onopen?.()) }
  send(raw: string) { this.sent.push(JSON.parse(raw)) }
  close() { if (!this.closed) { this.closed = true; this.onclose?.() } }
  reply(id: number, result: unknown) { this.onmessage?.({ data: JSON.stringify({ jsonrpc: '2.0', id, result }) }) }
  confirmAll() { for (const s of this.sent) this.reply(s.id, `0xsub${s.id}`) }
  push() { this.onmessage?.({ data: JSON.stringify({ jsonrpc: '2.0', method: 'eth_subscription', params: { subscription: '0xsub1', result: {} } }) }) }
}

const Impl = FakeSocket as unknown as typeof WebSocket
let stop: (() => void) | null = null
afterEach(() => { stop?.(); stop = null; FakeSocket.all = [] })

describe('arcLive', () => {
  test('subscribes to transfers and payments involving only this wallet', async () => {
    stop = startArcLive(ME, { tokens: TOKENS, socialPay: SP, WebSocketImpl: Impl, url: 'wss://test' })
    await wait(5)
    const s = FakeSocket.all[0]
    expect(s.url).toBe('wss://test')
    expect(s.sent.map((m) => m.method)).toEqual(['eth_subscribe', 'eth_subscribe', 'eth_subscribe', 'eth_subscribe'])
    const padded = `0x${'0'.repeat(24)}${ME.slice(2)}`
    const [a, b, c, d] = s.sent.map((m) => m.params[1] as { address: unknown; topics: (string | null)[] })
    expect(a.topics[1]).toBe(padded)
    expect(b.topics[2]).toBe(padded)
    expect(c.address).toBe(SP)
    expect(d.topics[2]).toBe(padded)
    expect(getLiveStatus()).toBe('connecting')
    s.confirmAll()
    expect(isLive()).toBe(true)
  })

  test('several logs from one transaction cause one refresh', async () => {
    const events: LiveEvent[] = []
    const off = onChainEvent((e) => events.push(e))
    stop = startArcLive(ME, { tokens: TOKENS, WebSocketImpl: Impl })
    await wait(5)
    const s = FakeSocket.all[0]
    s.confirmAll()
    s.push(); s.push(); s.push()
    await wait(200)
    off()
    expect(events.filter((e) => e.kind === 'wallet').length).toBe(1)
  })

  test('falls back (status down) when the socket drops, then reconnects and asks for a refresh', async () => {
    const events: LiveEvent[] = []
    const off = onChainEvent((e) => events.push(e))
    stop = startArcLive(ME, { tokens: TOKENS, WebSocketImpl: Impl, backoffMs: 10 })
    await wait(5)
    FakeSocket.all[0].confirmAll()
    expect(isLive()).toBe(true)
    FakeSocket.all[0].close()
    expect(getLiveStatus()).toBe('down')
    expect(isLive()).toBe(false)
    await wait(60)
    expect(FakeSocket.all.length).toBe(2)
    FakeSocket.all[1].confirmAll()
    expect(isLive()).toBe(true)
    off()
    expect(events.some((e) => e.kind === 'resync')).toBe(true)
  })

  test('a refused subscription is treated as a failure, not as live', async () => {
    stop = startArcLive(ME, { tokens: TOKENS, WebSocketImpl: Impl, backoffMs: 1000 })
    await wait(5)
    const s = FakeSocket.all[0]
    s.onmessage?.({ data: JSON.stringify({ jsonrpc: '2.0', id: 1, error: { message: 'no' } }) })
    expect(isLive()).toBe(false)
    expect(getLiveStatus()).toBe('down')
  })

  test('stopping closes the socket and turns live off', async () => {
    stop = startArcLive(ME, { tokens: TOKENS, WebSocketImpl: Impl })
    await wait(5)
    FakeSocket.all[0].confirmAll()
    stop()
    stop = null
    expect(FakeSocket.all[0].closed).toBe(true)
    expect(getLiveStatus()).toBe('off')
  })

  test('an invalid address never opens a socket', () => {
    stop = startArcLive('not-an-address', { tokens: TOKENS, WebSocketImpl: Impl })
    expect(FakeSocket.all.length).toBe(0)
  })
})
