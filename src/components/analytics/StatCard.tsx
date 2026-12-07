'use client'
import type { ReactNode } from 'react'

/** A stat tile: small label, big number, one line under it. `tinted` gives it the indigo top border used on Swap. */
export function StatCard({ label, value, sub, subTone = 'muted', tinted = false, icon }: {
  label: string
  value: string
  sub?: string
  subTone?: 'muted' | 'good'
  tinted?: boolean
  icon?: ReactNode
}) {
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-[15px]" style={{ color: 'var(--muted)' }}>
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="display tabnum mt-1 text-[32px] font-bold leading-tight tracking-tight" style={{ color: 'var(--ink)' }}>{value}</div>
      {sub && <div className="tabnum mt-0.5 truncate text-[15px]" style={{ color: subTone === 'good' ? 'var(--success)' : 'var(--muted)' }}>{sub}</div>}
    </>
  )
  return tinted ? (
    <div data-tc="" className="min-w-0 rounded-[26px] px-4 py-3.5">{body}</div>
  ) : (
    <div className="min-w-0 rounded-[26px] px-4 py-3.5" style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)' }}>{body}</div>
  )
}
