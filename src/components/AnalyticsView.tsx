'use client'

import { Suspense, lazy, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeftRight, RefreshCw, Waypoints } from 'lucide-react'
import { toneVars } from './dashboard/ui'
import { StatCard } from './analytics/StatCard'
import { PageHeader } from './ui/PageHeader'
import { AnalyticsSkeleton, ChartsSkeleton } from './analytics/Skeletons'
import { useAnalytics } from '../hooks/useAnalytics'
import type { Range } from '../../lib/analyticsRange'

// The charts are only downloaded once this page is open.
const Charts = lazy(() => import('./analytics/Charts'))

const RANGES: { id: Range; label: string; text: string }[] = [
  { id: '24h', label: '24h', text: 'in 24h' },
  { id: '7d', label: '7d', text: 'this week' },
  { id: '30d', label: '30d', text: 'in 30d' },
  { id: 'all', label: 'All', text: 'all time' },
]

const n = (v: number) => v.toLocaleString('en-US')
const money = (v: number) => `$${v.toLocaleString('en-US', { maximumFractionDigits: v >= 1000 ? 0 : 2, minimumFractionDigits: v >= 1000 || v % 1 === 0 ? 0 : 2 })}`

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`
}

export function AnalyticsView() {
  const [range, setRange] = useState<Range>('7d')
  const { report, loading, refreshing, error, refresh } = useAnalytics(range)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  const rangeText = RANGES.find((r) => r.id === range)?.text ?? ''

  return (
    <div className="tone-scope mx-auto max-w-2xl space-y-3 px-4 pb-8 pt-4" style={toneVars('indigo')}>
      <PageHeader title="Analytics" />
      <div className="relative flex items-center justify-center">
        <span className="inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold"
          style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)', color: 'var(--tone-text, var(--ink))' }}>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--success)' }} aria-hidden />
          SocialPay data · Arc Mainnet
        </span>
        <button type="button" onClick={refresh} disabled={refreshing} aria-label="Refresh analytics"
          className="absolute right-0 flex h-11 w-11 items-center justify-center rounded-full transition-transform active:scale-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
          style={{ color: 'var(--muted)' }}>
          <RefreshCw size={20} className={refreshing ? 'animate-spin' : ''} aria-hidden />
        </button>
      </div>

      <div role="tablist" aria-label="Time range" className="grid grid-cols-4 gap-1 rounded-full p-1.5"
        style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)' }}>
        {RANGES.map((r) => {
          const active = r.id === range
          return (
            <button key={r.id} role="tab" aria-selected={active} onClick={() => setRange(r.id)}
              className="relative h-11 rounded-full text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
              style={{ color: active ? '#fff' : 'var(--ink)' }}>
              {active && (
                <motion.span layoutId="analytics-range-pill" className="absolute inset-0 rounded-full"
                  style={{ background: 'var(--pill-active, linear-gradient(135deg, #1f3260, #14213d))', boxShadow: '0 10px 22px -10px rgba(20,33,61,0.6)' }}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
              )}
              <span className="relative">{r.label}</span>
            </button>
          )
        })}
      </div>

      {error && !report && (
        <div className="rounded-2xl p-4 text-sm" role="alert" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>{error}</div>
      )}

      {report && !report.configured ? (
        <div className="rounded-[26px] p-5 text-center text-sm" style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)', color: 'var(--muted)' }}>
          Analytics needs the SocialPay database, which is not set up on this server. No numbers are shown until it is.
        </div>
      ) : loading || !report ? (
        error ? null : <AnalyticsSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard tinted label="Total users" value={n(report.users.total)} sub={`+${n(report.users.new)} ${rangeText}`} subTone="good" />
            <StatCard tinted label="Active users" value={n(report.users.activeWeekly)} sub={`weekly · ${n(report.users.activeDaily)} today`} />
            <StatCard tinted label="Wallet connects" value={n(report.connects.total)} sub={`${n(report.connects.unique)} unique`} />
            <StatCard tinted label="Contract payments" value={n(report.payments.count)} sub={`${n(report.payments.uniquePayers)} ${report.payments.uniquePayers === 1 ? 'payer' : 'payers'} · ${money(report.payments.volume)} volume`} />
          </div>

          <Suspense fallback={<ChartsSkeleton />}>
            <Charts report={report} />
          </Suspense>

          <div className="grid grid-cols-2 gap-3">
            <StatCard icon={<ArrowLeftRight size={16} aria-hidden />} label="Swaps" value={n(report.swaps.count)} sub={`${money(report.swaps.volume)} volume`} />
            <StatCard icon={<Waypoints size={16} aria-hidden />} label="Bridges" value={n(report.bridges.count)} sub={`${money(report.bridges.volume)} volume`} />
          </div>

          <div className="space-y-1 px-2 pt-1 text-center text-[12px] leading-snug" style={{ color: 'var(--muted)' }}>
            <p>Updated {ago(now - report.generatedAt)}{refreshing ? ' · refreshing' : ''}{error ? ` · ${error}` : ''}</p>
            <p>Users are wallets that signed in to SocialPay, plus earlier wallets found in its chat, posts, profiles and payment history. Connects are counted{report.trackedSince ? ` since ${new Date(report.trackedSince).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : ' from the first sign-in'}.</p>
            <p>Contract payments include tips sent through the ArcSocialPay contract. Swap and bridge volume counts USDC amounts reported by the app; Arc swaps are checked against the Arc node.</p>
            {report.notes.map((t) => <p key={t}>{t}</p>)}
          </div>
        </>
      )}
    </div>
  )
}
