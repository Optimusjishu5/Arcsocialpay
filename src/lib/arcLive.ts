// Live updates from Arc over its public WebSocket (eth_subscribe). It listens only for events that
// involve the connected wallet (token transfers and ArcSocialPay payments), and tells the app to
// refresh the balance and activity right away. Reads and signing stay on HTTP, so a socket problem
// can never affect a payment. If the socket cannot connect or drops, `isLive()` turns false and the
// normal polling takes over again; the socket reconnects with growing delays.

export const ARC_WS_URL = 'wss://rpc.mainnet.arc.io'
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'

export type LiveStatus = 'off' | 'connecting' | 'live' | 'down'
export interface LiveEvent { kind: 'wallet' | 'resync' }

let status: LiveStatus = 'off'
const eventListeners = new Set<(e: LiveEvent) => void>()
const statusListeners = new Set<() => void>()

export const getLiveStatus = (): LiveStatus => status
/** True while the socket is connected and subscribed. */
export const isLive = (): boolean => status === 'live'

function setStatus(next: LiveStatus) {
  if (status === next) return
  status = next
  statusListeners.forEach((cb) => cb())
}

export function onChainEvent(cb: (e: LiveEvent) => void): () => void {
  eventListeners.add(cb)
  return () => { eventListeners.delete(cb) }
}

export function onLiveStatus(cb: () => void): () => void {
  statusListeners.add(cb)
  return () => { statusListeners.delete(cb) }
}

const emit = (e: LiveEvent) => eventListeners.forEach((cb) => cb(e))
/** Ask everything that listens to chain events to refresh now (used after a transaction settles). */
export const emitChainEvent = (kind: LiveEvent['kind'] = 'wallet') => emit({ kind })
const padTopic = (address: string) => `0x${'0'.repeat(24)}${address.slice(2).toLowerCase()}`

export interface LiveOptions {
  /** Token contracts whose transfers matter (USDC, EURC, cirBTC). */
  tokens: string[]
  /** The ArcSocialPay contract, if configured. */
  socialPay?: string
  url?: string
  WebSocketImpl?: typeof WebSocket
  pingMs?: number
  hiddenCloseMs?: number
  /** First reconnect delay (ms); grows on repeated failures. */
  backoffMs?: number
}

const PING_ID = 9000

/** Open the socket for this wallet. Returns a function that closes it. */
export function startArcLive(address: string, opts: LiveOptions): () => void {
  const WS = opts.WebSocketImpl ?? (typeof WebSocket !== 'undefined' ? WebSocket : undefined)
  if (!WS || !/^0x[0-9a-fA-F]{40}$/.test(address)) return () => undefined
  const me = padTopic(address)
  const url = opts.url ?? ARC_WS_URL
  const pingMs = opts.pingMs ?? 25_000
  const hiddenCloseMs = opts.hiddenCloseMs ?? 30_000

  const subs: { id: number; params: unknown }[] = [
    { id: 1, params: ['logs', { address: opts.tokens, topics: [TRANSFER_TOPIC, me] }] },
    { id: 2, params: ['logs', { address: opts.tokens, topics: [TRANSFER_TOPIC, null, me] }] },
  ]
  if (opts.socialPay) {
    subs.push({ id: 3, params: ['logs', { address: opts.socialPay, topics: [null, me] }] })
    subs.push({ id: 4, params: ['logs', { address: opts.socialPay, topics: [null, null, me] }] })
  }

  let ws: WebSocket | null = null
  let stopped = false
  const baseBackoff = opts.backoffMs ?? 1_000
  let backoff = baseBackoff
  let confirmed = 0
  let hadConnection = false
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let pingTimer: ReturnType<typeof setInterval> | undefined
  let pongTimer: ReturnType<typeof setTimeout> | undefined
  let hideTimer: ReturnType<typeof setTimeout> | undefined
  let burstTimer: ReturnType<typeof setTimeout> | undefined

  const clearTimers = () => {
    clearTimeout(reconnectTimer)
    clearInterval(pingTimer)
    clearTimeout(pongTimer)
  }

  function emitSoon() {
    // Several logs from one transaction arrive together: refresh once.
    clearTimeout(burstTimer)
    burstTimer = setTimeout(() => emit({ kind: 'wallet' }), 120)
  }

  function drop() {
    clearInterval(pingTimer)
    clearTimeout(pongTimer)
    try { ws?.close() } catch { /* already closed */ }
    ws = null
    if (stopped) return
    setStatus('down')
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    const delay = Math.min(30_000, backoff) * (0.8 + Math.random() * 0.4)
    backoff = Math.min(30_000, backoff * 2)
    clearTimeout(reconnectTimer)
    reconnectTimer = setTimeout(connect, delay)
  }

  function connect() {
    if (stopped || ws) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    setStatus('connecting')
    confirmed = 0
    let socket: WebSocket
    try { socket = new WS!(url) } catch { drop(); return }
    ws = socket
    socket.onopen = () => {
      for (const s of subs) socket.send(JSON.stringify({ jsonrpc: '2.0', id: s.id, method: 'eth_subscribe', params: s.params }))
    }
    socket.onmessage = (m) => {
      let msg: { id?: number; result?: unknown; error?: unknown; method?: string }
      try { msg = JSON.parse(String(m.data)) } catch { return }
      if (msg.method === 'eth_subscription') { emitSoon(); return }
      if (msg.id === PING_ID) { clearTimeout(pongTimer); return }
      if (msg.id !== undefined && msg.id >= 1 && msg.id <= subs.length) {
        if (msg.error || !msg.result) { drop(); return }
        confirmed++
        if (confirmed === subs.length) {
          setStatus('live')
          backoff = baseBackoff
          // After a reconnect, events may have been missed: ask everything to refresh once.
          if (hadConnection) emit({ kind: 'resync' })
          hadConnection = true
          clearInterval(pingTimer)
          pingTimer = setInterval(() => {
            try { socket.send(JSON.stringify({ jsonrpc: '2.0', id: PING_ID, method: 'eth_blockNumber', params: [] })) } catch { drop(); return }
            clearTimeout(pongTimer)
            pongTimer = setTimeout(drop, 6_000)
          }, pingMs)
        }
      }
    }
    socket.onerror = () => { /* onclose follows */ }
    socket.onclose = () => { if (ws === socket) drop() }
  }

  const onVisibility = () => {
    if (typeof document === 'undefined') return
    if (document.visibilityState === 'hidden') {
      clearTimeout(hideTimer)
      hideTimer = setTimeout(() => {
        // A hidden tab does not need a live connection.
        clearTimers()
        try { ws?.close() } catch { /* already closed */ }
        ws = null
        setStatus('off')
      }, hiddenCloseMs)
    } else {
      clearTimeout(hideTimer)
      if (!ws) { backoff = baseBackoff; connect(); emit({ kind: 'resync' }) }
    }
  }

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
  connect()

  return () => {
    stopped = true
    clearTimers()
    clearTimeout(hideTimer)
    clearTimeout(burstTimer)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    try { ws?.close() } catch { /* already closed */ }
    ws = null
    setStatus('off')
  }
}
