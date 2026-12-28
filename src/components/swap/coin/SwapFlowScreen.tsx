'use client'

import type { CSSProperties, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, BadgePercent, Fuel, Gauge, Route, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { Coin3D, type CoinToken } from './Coin3D'
import { Confetti, HeroCoin, RainScene, SlotScene } from './CoinScenes'
import type { FlowPhase } from './useSwapFlow'

export type FlowIcon = 'fee' | 'gas' | 'slip' | 'route' | 'rate' | 'min'
export interface FlowRow { label: string; value: string; icon?: FlowIcon }

const ICONS = { fee: BadgePercent, gas: Fuel, slip: SlidersHorizontal, route: Route, rate: Gauge, min: ShieldCheck } as const

/** What the screens show: the real tokens, amounts and detail rows of the swap. */
export interface FlowData {
  tokenIn: CoinToken
  tokenOut: CoinToken
  amountIn: string
  amountOut: string
  rows: FlowRow[]
}

export interface SwapFlowScreenProps extends FlowData {
  phase: Exclude<FlowPhase, 'closed'>
  /** What the wallet is being asked right now, for example "Confirm in your wallet...". */
  status?: string
  /** Receipt link shown on the complete screen. */
  receipt?: ReactNode
  /** The confirm button is off while the price is being refreshed. */
  canConfirm?: boolean
  onBack: () => void
  onConfirm: () => void
  onDone: () => void
  /** Wording for flows that are not a swap, such as a bridge. */
  copy?: { title: string; sub: string; completeLabel: string; fromLine: string; note: string }
  /** Lets the person return to the form while a long transfer keeps going. */
  onHide?: () => void
}

const SHELL: CSSProperties = {
  background: 'var(--surface-strong)', border: '1px solid var(--border)', boxShadow: '0 30px 60px -36px var(--tone-glow, rgba(20,33,61,.4))',
}
const TILE: CSSProperties = { background: 'color-mix(in srgb, var(--ink, #111) 4.5%, var(--surface-strong))' }

function Rows({ rows }: { rows: FlowRow[] }) {
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => {
        const Icon = ICONS[r.icon ?? 'fee']
        return (
          <li key={r.label} className="flex items-center gap-3 text-base">
            <Icon size={20} strokeWidth={1.8} style={{ color: 'var(--muted)' }} className="flex-shrink-0" aria-hidden />
            <span className="flex-1 min-w-0 truncate" style={{ color: 'var(--ink-2)' }}>{r.label}</span>
            <span className="tabnum text-right font-medium" style={{ color: 'var(--ink)' }}>{r.value}</span>
          </li>
        )
      })}
    </ul>
  )
}

function Heading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="px-6 pb-7 pt-1 text-center">
      <h2 className="text-balance text-[26px] sm:text-[30px] font-semibold" style={{ color: 'var(--ink)', letterSpacing: '-0.025em' }}>{title}</h2>
      <p className="tabnum mt-2 text-base" style={{ color: 'var(--muted)' }}>{sub}</p>
    </div>
  )
}

export function SwapFlowScreen(p: SwapFlowScreenProps) {
  const pair = `${p.tokenIn.symbol} for ${p.tokenOut.symbol}`
  const amounts = p.copy?.sub ?? `${p.amountIn} ${p.tokenIn.symbol}  →  ${p.amountOut} ${p.tokenOut.symbol}`
  const title = p.copy?.title ?? `Swapping ${pair}`

  if (p.phase === 'review') {
    return (
      <div className="rounded-[32px] p-4 sm:p-5" style={SHELL}>
        <div className="relative flex items-center justify-center min-h-[48px]">
          <button
            type="button" onClick={p.onBack} aria-label="Back to swap"
            className="absolute left-0 grid h-12 w-12 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
            style={{ ...TILE, color: 'var(--ink)' }}
          ><ArrowLeft size={22} /></button>
          <h2 className="text-lg font-semibold" style={{ color: 'var(--ink)', letterSpacing: '-0.01em' }}>Review swap</h2>
        </div>
        <div className="relative mt-4 grid grid-cols-2 gap-3">
          {([['You send', p.tokenIn, p.amountIn], ['You receive', p.tokenOut, p.amountOut]] as const).map(([label, t, amt], i) => (
            <div key={label} className="flex min-w-0 flex-col items-center rounded-[24px] px-2 pb-5 pt-5" style={TILE}>
              <Coin3D token={t} size={112} layers={14} thick={0.12} float shadow crisp pose={{ rx: -10, ry: i ? 16 : -16 }} />
              <span className="mt-5 text-base" style={{ color: 'var(--muted)' }}>{label}</span>
              <span className="tabnum mt-1 max-w-full truncate text-[26px] font-semibold" style={{ color: 'var(--ink)', letterSpacing: '-0.02em' }}>{amt}</span>
              <span className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>{t.symbol}</span>
            </div>
          ))}
          <span
            className="absolute left-1/2 top-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[14px]"
            style={{ ...TILE, color: 'var(--ink-2)', boxShadow: '0 0 0 6px var(--surface-strong)' }} aria-hidden
          ><ArrowRight size={20} /></span>
        </div>
        <div className="mt-6 px-1.5"><Rows rows={p.rows} /></div>
        <button type="button" className="btn-glossy mt-6" disabled={!p.canConfirm} onClick={p.onConfirm}>Confirm swap</button>
      </div>
    )
  }

  if (p.phase === 'swapping') {
    return (
      <div className="overflow-hidden rounded-[32px] pb-8" style={SHELL} role="status" aria-live="polite">
        <SlotScene token={p.tokenIn} />
        <Heading title={title} sub={amounts} />
        <div className="flex flex-col items-center gap-3">
          <span className="cs-bar" aria-hidden />
          {p.status && <p className="px-6 text-center text-sm" style={{ color: 'var(--muted)' }}>{p.status}</p>}
          {p.onHide && <button type="button" onClick={p.onHide} className="text-sm underline underline-offset-2" style={{ color: 'var(--muted)' }}>Hide this screen. The transfer keeps going.</button>}
        </div>
      </div>
    )
  }

  const complete = p.phase === 'complete'
  return (
    <div className="overflow-hidden rounded-[32px]" style={SHELL} role="status" aria-live="polite">
      <RainScene token={p.tokenOut}>
        {complete && <><HeroCoin token={p.tokenOut} /><Confetti /></>}
      </RainScene>
      {!complete ? (
        <div className="pb-8"><Heading title={title} sub={amounts} /></div>
      ) : (
        <div className="px-4 pb-4 pt-1 sm:px-5 sm:pb-5">
          <div className="text-center">
            <p className="text-lg" style={{ color: 'var(--muted)' }}>{p.copy?.completeLabel ?? 'Swap complete'}</p>
            <p className="tabnum mt-1 flex items-baseline justify-center gap-2" style={{ color: 'var(--ink)' }}>
              <span className="max-w-[78%] truncate text-[44px] font-semibold leading-tight sm:text-[52px]" style={{ letterSpacing: '-0.03em' }}>+{p.amountOut}</span>
              <span className="text-[26px] font-semibold sm:text-[30px]" style={{ color: 'var(--ink-2)' }}>{p.tokenOut.symbol}</span>
            </p>
            <p className="tabnum mt-2 text-base" style={{ color: 'var(--muted)' }}>{p.copy?.fromLine ?? `From ${p.amountIn} ${p.tokenIn.symbol}`}</p>
          </div>
          <div className="mt-5 rounded-[22px] p-4" style={TILE}>
            <Rows rows={p.rows} />
            <p className="mt-3 text-xs" style={{ color: 'var(--subtle)' }}>{p.copy?.note ?? 'Shown as quoted. The exact amount is on the receipt.'}</p>
          </div>
          {p.receipt && <div className="mt-3">{p.receipt}</div>}
          <button type="button" className="btn-glossy mt-4" onClick={p.onDone}>Done</button>
        </div>
      )}
    </div>
  )
}
