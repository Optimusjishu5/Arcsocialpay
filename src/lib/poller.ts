// One shared way to poll: only while the tab is visible, slower when nobody is using the page, and
// right away when the user comes back. Replaces a dozen always-on setInterval timers.

export interface PollerOptions {
  /** Normal gap between runs, in ms. */
  baseMs: number
  /** Slowest gap when the page has been idle. Default 15 s. */
  maxMs?: number
  /** How many times slower to poll once the user has been idle for IDLE_AFTER_MS. 1 keeps the pace. Default 3. */
  idleFactor?: number
  /** Run once more when the tab is hidden, so a pending save is not left waiting. */
  runOnHide?: boolean
}

export const IDLE_AFTER_MS = 60_000

let lastActive = Date.now()
let listening = false

function listen() {
  if (listening || typeof window === 'undefined') return
  listening = true
  const mark = () => { lastActive = Date.now() }
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const) window.addEventListener(ev, mark, { passive: true })
}

/** The gap to wait before the next run. Pure, so it can be tested. */
export function nextDelay(o: PollerOptions, idleMs: number): number {
  const factor = o.idleFactor ?? 3
  const max = o.maxMs ?? 15_000
  if (factor <= 1 || idleMs < IDLE_AFTER_MS) return o.baseMs
  return Math.min(Math.max(o.baseMs, max), o.baseMs * factor)
}

/** Starts polling `fn`. It never overlaps itself. Returns a function that stops it. */
export function startPoller(fn: () => unknown, opts: PollerOptions): () => void {
  if (typeof window === 'undefined') return () => {}
  listen()
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let running = false

  const schedule = () => {
    if (stopped || document.visibilityState === 'hidden') return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { void run() }, nextDelay(opts, Date.now() - lastActive))
  }

  async function run() {
    if (stopped || running) return
    running = true
    try { await fn() } catch { /* each poll is best effort */ } finally {
      running = false
      schedule()
    }
  }

  const onVisibility = () => {
    if (stopped) return
    if (document.visibilityState === 'visible') {
      lastActive = Date.now()
      if (timer) clearTimeout(timer)
      void run()
    } else {
      if (timer) { clearTimeout(timer); timer = null }
      if (opts.runOnHide) void run()
    }
  }
  document.addEventListener('visibilitychange', onVisibility)
  schedule()

  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
