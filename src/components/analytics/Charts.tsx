'use client'
import { useId, useState } from 'react'
import type { AnalyticsReport } from '../../../lib/analytics'
import type { Range } from '../../../lib/analyticsRange'

const W = 320
const H = 124

const fmtDate = (t: number, range: Range) => {
  const d = new Date(t)
  if (range === '24h') return d.toLocaleTimeString('en-US', { hour: 'numeric' })
  if (range === '7d') return d.toLocaleDateString('en-US', { weekday: 'short' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** About five evenly spaced labels along the bottom. */
function Ticks({ times, range }: { times: number[]; range: Range }) {
  const n = times.length
  const idx = n <= 5 ? times.map((_, i) => i) : [0, 1, 2, 3, 4].map((k) => Math.round((k * (n - 1)) / 4))
  return (
    <div className="mt-1 flex justify-between px-1.5 text-[13px]" style={{ color: 'var(--muted)' }} aria-hidden>
      {idx.map((i) => <span key={i}>{fmtDate(times[i], range)}</span>)}
    </div>
  )
}

function Card({ title, readout, children }: { title: string; readout: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[26px] px-4 pb-3 pt-4" style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)' }}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-[19px] font-semibold" style={{ color: 'var(--ink)' }}>{title}</h2>
        <span className="tabnum truncate text-[13px]" style={{ color: 'var(--muted)' }} aria-live="polite">{readout}</span>
      </div>
      {children}
    </section>
  )
}

function UsersChart({ report }: { report: AnalyticsReport }) {
  const id = useId()
  const pts = report.series.users
  const [hover, setHover] = useState<number | null>(null)
  const n = pts.length
  const vs = pts.map((p) => p.v)
  const lo = Math.min(...vs)
  const hi = Math.max(...vs)
  const x = (i: number) => 8 + (n <= 1 ? 0 : (i / (n - 1)) * (W - 16))
  const y = (v: number) => (hi === lo ? H / 2 : H - 10 - ((v - lo) / (hi - lo)) * (H - 28))
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const area = `${line} L${x(n - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z`
  const cur = hover ?? n - 1
  const point = pts[cur]
  return (
    <Card title="Users over time" readout={point ? `${point.v.toLocaleString('en-US')} users · ${fmtDate(point.t, report.range)}` : ''}>
      <svg
        viewBox={`0 0 ${W} ${H}`} className="mt-3 h-[124px] w-full touch-pan-y" role="img"
        aria-label={`Users over time: ${vs[0]?.toLocaleString('en-US') ?? 0} at the start, ${vs[n - 1]?.toLocaleString('en-US') ?? 0} now.`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))))
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--tone-to, #4f6bff)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--tone-to, #4f6bff)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={H - 2} y2={H - 2} stroke="var(--border)" strokeWidth="1" />
        {n > 1 && <path d={area} fill={`url(#${id})`} />}
        {n > 1 && <path d={line} fill="none" stroke="var(--tone-to, #4f6bff)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
        {point && <circle cx={x(cur)} cy={y(point.v)} r="4.5" fill="var(--tone-to, #4f6bff)" stroke="var(--surface-strong)" strokeWidth="2" />}
      </svg>
      <Ticks times={pts.map((p) => p.t)} range={report.range} />
    </Card>
  )
}

/** The users chart, in its own piece that is only downloaded when the Analytics page opens. */
export default function AnalyticsCharts({ report }: { report: AnalyticsReport }) {
  return (
    <>
      <UsersChart report={report} />
    </>
  )
}
