// A small shared cache with stale-while-revalidate behaviour:
//  - a saved value is returned at once (memory first, then browser storage),
//  - a fresh request runs in the background and replaces it,
//  - identical requests made at the same time share one call,
//  - failed requests retry, and the last good value stays available.
// Values are always real: a key that has never loaded has no value (callers show a skeleton).

import { useCallback, useEffect, useRef, useState } from 'react'
import { withRetry } from './fetchJson'

interface Entry<T> { value: T; at: number }

const mem = new Map<string, Entry<unknown>>()
const inflight = new Map<string, Promise<unknown>>()
const listeners = new Map<string, Set<() => void>>()
const PREFIX = 'socialpay:cache:v1:'

function storage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}

function notify(key: string) {
  listeners.get(key)?.forEach((cb) => cb())
}

export function subscribeKey(key: string, cb: () => void): () => void {
  let set = listeners.get(key)
  if (!set) { set = new Set(); listeners.set(key, set) }
  set.add(cb)
  return () => { set!.delete(cb); if (set!.size === 0) listeners.delete(key) }
}

/** The saved entry for a key (memory, then storage), without fetching. */
export function peek<T>(key: string): Entry<T> | undefined {
  const hit = mem.get(key)
  if (hit) return hit as Entry<T>
  const s = storage()
  if (!s) return undefined
  try {
    const raw = s.getItem(PREFIX + key)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as { v?: unknown; at?: unknown }
    if (typeof parsed.at !== 'number' || parsed.v === undefined) return undefined
    const entry = { value: parsed.v as T, at: parsed.at }
    mem.set(key, entry)
    return entry
  } catch { return undefined }
}

export function setCached<T>(key: string, value: T, persist = false): void {
  const entry = { value, at: Date.now() }
  mem.set(key, entry)
  if (persist) {
    try { storage()?.setItem(PREFIX + key, JSON.stringify({ v: value, at: entry.at })) } catch { /* storage full */ }
  }
  notify(key)
}

/** Mark matching entries as out of date so the next read refreshes them (value is kept). */
export function invalidate(keyOrPrefix: string): void {
  for (const [key, entry] of mem) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      mem.set(key, { value: entry.value, at: 0 })
      notify(key)
    }
  }
}

export function clearCache(): void {
  mem.clear()
  inflight.clear()
}

export interface CacheOptions {
  /** How long a value counts as fresh. */
  ttl: number
  persist?: boolean
  retries?: number
  /** Ignore freshness and refresh now. */
  force?: boolean
  signal?: AbortSignal
}

/** Fresh value from cache if still within ttl, otherwise one shared network call. */
export function fetchCached<T>(key: string, fetcher: (signal?: AbortSignal) => Promise<T>, opts: CacheOptions): Promise<T> {
  const hit = peek<T>(key)
  if (hit && !opts.force && Date.now() - hit.at < opts.ttl) return Promise.resolve(hit.value)
  const running = inflight.get(key)
  if (running) return running as Promise<T>
  const p = withRetry(() => fetcher(opts.signal), { retries: opts.retries ?? 2, signal: opts.signal })
    .then((value) => { setCached(key, value, opts.persist); return value })
    .finally(() => { inflight.delete(key) })
  inflight.set(key, p)
  return p
}

export interface CachedState<T> {
  data: T | undefined
  /** Showing a saved value while a refresh runs or after a refresh failed. */
  stale: boolean
  loading: boolean
  error: Error | null
  retry: () => void
}

/**
 * Hook: returns the saved value immediately, refreshes it in the background every `refreshMs`
 * (only while the tab is visible) and keeps the last good value if a refresh fails.
 */
export function useCached<T>(
  key: string | null,
  fetcher: (signal?: AbortSignal) => Promise<T>,
  opts: { ttl: number; refreshMs?: number; persist?: boolean; retries?: number },
): CachedState<T> {
  const fetcherRef = useRef(fetcher)
  useEffect(() => { fetcherRef.current = fetcher })
  const [, bump] = useState(0)
  const [error, setError] = useState<Error | null>(null)
  const [loading, setLoading] = useState(false)
  const [nonce, setNonce] = useState(0)
  const ttl = opts.ttl
  const refreshMs = opts.refreshMs
  const persist = opts.persist
  const retries = opts.retries

  useEffect(() => {
    if (!key) return
    return subscribeKey(key, () => bump((n) => n + 1))
  }, [key])

  useEffect(() => {
    if (!key) return
    let alive = true
    const run = (force: boolean) => {
      void Promise.resolve().then(() => { if (alive) setLoading(true) })
      fetchCached(key, (s) => fetcherRef.current(s), { ttl, persist, retries, force })
        .then(() => { if (alive) setError(null) })
        .catch((e: unknown) => { if (alive) setError(e instanceof Error ? e : new Error('Request failed')) })
        .finally(() => { if (alive) setLoading(false) })
    }
    run(nonce > 0)
    if (!refreshMs) return () => { alive = false }
    const id = setInterval(() => { if (document.visibilityState === 'visible') run(true) }, refreshMs)
    return () => { alive = false; clearInterval(id) }
  }, [key, ttl, refreshMs, persist, retries, nonce])

  const entry = key ? peek<T>(key) : undefined
  const stale = !!entry && (error !== null || entry.at === 0)
  const retry = useCallback(() => setNonce((n) => n + 1), [])
  return { data: entry?.value, stale, loading, error, retry }
}
