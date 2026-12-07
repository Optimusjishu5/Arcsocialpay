'use client'

const block = 'animate-pulse'
const fill = { background: 'color-mix(in srgb, var(--tone-from, #5fbeff) 16%, var(--surface-strong))' }

/** What the page looks like while the first numbers load, so nothing jumps when they arrive. */
export function AnalyticsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading analytics" className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className={`h-[104px] rounded-[26px] ${block}`} style={fill} />)}
      </div>
      <div className={`h-[210px] rounded-[26px] ${block}`} style={fill} />
      <div className="grid grid-cols-2 gap-3">
        {[0, 1].map((i) => <div key={i} className={`h-[96px] rounded-[26px] ${block}`} style={fill} />)}
      </div>
    </div>
  )
}

export function ChartsSkeleton() {
  return (
    <div aria-busy="true">
      <div className={`h-[210px] rounded-[26px] ${block}`} style={fill} />
    </div>
  )
}
