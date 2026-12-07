// One fetch helper for every client request: a timeout, cancellation, retries with growing
// delays (network errors, 429 and 5xx only) and a readable error. Never retries a 4xx.

export class HttpError extends Error {
  status: number
  retryAfterMs?: number
  constructor(message: string, status: number, retryAfterMs?: number) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

export interface RetryOptions {
  retries?: number
  baseMs?: number
  maxMs?: number
  signal?: AbortSignal
  /** Return false to stop retrying for this error. */
  shouldRetry?: (error: unknown, attempt: number) => boolean
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    const onAbort = () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')) }
    signal?.addEventListener('abort', onAbort, { once: true })
  })

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** Run `fn`, retrying with exponential backoff and jitter. Aborts stop immediately. */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 2
  const baseMs = opts.baseMs ?? 400
  const maxMs = opts.maxMs ?? 4_000
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt)
    } catch (error) {
      if (isAbort(error) || opts.signal?.aborted) throw error
      if (attempt >= retries) throw error
      if (opts.shouldRetry && !opts.shouldRetry(error, attempt)) throw error
      const hinted = error instanceof HttpError ? error.retryAfterMs : undefined
      const backoff = Math.min(maxMs, baseMs * 2 ** attempt)
      const delay = hinted !== undefined ? Math.min(hinted, 5_000) : backoff / 2 + Math.random() * (backoff / 2)
      await sleep(delay, opts.signal)
    }
  }
}

function retryable(error: unknown): boolean {
  if (error instanceof HttpError) return error.status === 429 || error.status >= 500
  return true // network failure or timeout
}

export interface FetchJsonOptions extends RetryOptions {
  init?: RequestInit
  timeoutMs?: number
}

export async function fetchJson<T = unknown>(url: string, opts: FetchJsonOptions = {}): Promise<T> {
  return withRetry(async () => {
    const ctrl = new AbortController()
    const onAbort = () => ctrl.abort()
    opts.signal?.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 10_000)
    try {
      const res = await fetch(url, { ...opts.init, signal: ctrl.signal })
      if (!res.ok) {
        const retryAfter = Number(res.headers.get('retry-after'))
        let message = `Request failed (${res.status})`
        try {
          const body = (await res.json()) as { error?: unknown }
          if (typeof body?.error === 'string') message = body.error
        } catch { /* keep the generic message */ }
        throw new HttpError(message, res.status, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined)
      }
      return (await res.json()) as T
    } catch (e) {
      // A timeout aborts our own controller: report it as a normal (retryable) failure.
      if (isAbort(e) && !opts.signal?.aborted) throw new Error('The request timed out')
      throw e
    } finally {
      clearTimeout(timer)
      opts.signal?.removeEventListener('abort', onAbort)
    }
  }, { ...opts, shouldRetry: (e, a) => retryable(e) && (opts.shouldRetry ? opts.shouldRetry(e, a) : true) })
}

/** Keeps only the newest request of a kind: starting a new one aborts the previous. */
export function latestOnly() {
  let current: AbortController | null = null
  return {
    start(): AbortSignal {
      current?.abort()
      current = new AbortController()
      return current.signal
    },
    cancel() {
      current?.abort()
      current = null
    },
  }
}
