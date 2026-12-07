'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { startPoller } from '../lib/poller'
import type { AnalyticsReport } from '../../lib/analytics'
import type { Range } from '../../lib/analyticsRange'

// The last answer per range stays in memory, so switching between ranges is instant while a newer one loads.
const memory = new Map<Range, AnalyticsReport>()

export interface AnalyticsState {
  report: AnalyticsReport | null
  /** First load of this range with nothing to show yet. */
  loading: boolean
  /** A newer answer is being fetched (a refresh, or revalidating a remembered one). */
  refreshing: boolean
  error: string
  refresh: () => void
}

/** Loads SocialPay's analytics for a range and keeps it fresh every few minutes while the tab is open. */
export function useAnalytics(range: Range): AnalyticsState {
  const [reports, setReports] = useState<Partial<Record<Range, AnalyticsReport>>>(() => Object.fromEntries(memory))
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const seq = useRef(0)

  const load = useCallback(async (force: boolean) => {
    const mine = ++seq.current
    setRefreshing(true)
    try {
      const res = await fetch(`/api/analytics?range=${range}${force ? '&refresh=1' : ''}`, { headers: { accept: 'application/json' } })
      if (res.status === 429) throw new Error('Too many refreshes. Try again in a moment.')
      if (!res.ok) throw new Error('Could not load the analytics right now.')
      const data = (await res.json()) as AnalyticsReport
      if (mine !== seq.current) return
      memory.set(range, data)
      setReports((r) => ({ ...r, [range]: data }))
      setError('')
    } catch (e) {
      if (mine === seq.current) setError(e instanceof Error ? e.message : 'Could not load the analytics right now.')
    } finally {
      if (mine === seq.current) setRefreshing(false)
    }
  }, [range])

  useEffect(() => {
    void Promise.resolve().then(() => load(false))
    // The server keeps each answer for 5 minutes, so asking again sooner would only repeat it.
    return startPoller(() => { void load(false) }, { baseMs: 5 * 60_000, maxMs: 10 * 60_000, idleFactor: 2 })
  }, [load])

  const report = reports[range] ?? null
  return { report, loading: !report && !error, refreshing, error, refresh: () => { void load(true) } }
}
