'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpDown, ChevronDown, Wallet } from 'lucide-react'
import { TokenLogo } from './TokenLogo'
import './swap.css'

// Shared pieces of the swap screens: big amount cards, token pills, a flip
// button that spins, a slippage picker and an animated details panel.

/**
 * Cleans what the user types into an amount box. Returns the accepted text, or
 * null when the keystroke should be ignored (letters, a second dot, too many decimals).
 */
export function cleanAmountInput(raw: string, decimals: number): string | null {
  const typed = raw.replace(',', '.').replace(/\s/g, '')
  if (typed === '') return ''
  if (!/^\d*\.?\d*$/.test(typed)) return null
  const v = typed.startsWith('.') ? `0${typed}` : typed
  const [whole, frac] = v.split('.')
  if (frac !== undefined && frac.length > decimals) return null
  // "007" becomes "7" but "0.5" and "0" stay as typed.
  if (frac === undefined && whole.length > 1 && whole.startsWith('0')) return whole.replace(/^0+/, '') || '0'
  return v
}

function TokenPill({ value, tokens, onChange, token, onOpenPicker }: {
  value: string
  tokens: readonly string[]
  onChange: (t: string) => void
  token?: { symbol: string; logoURI?: string; address?: string }
  onOpenPicker?: () => void
}) {
  const pillStyle = { color: 'var(--ink)' }
  // Picker mode: opens the searchable token list with logos and balances.
  if (onOpenPicker) {
    return (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onOpenPicker() }}
        aria-label={`Choose token, ${value} selected`}
        aria-haspopup="dialog"
        className="sw-pill flex items-center gap-2 h-12 pl-2 pr-3 rounded-full font-semibold text-[17px] transition-transform active:scale-95 flex-shrink-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
        style={pillStyle}
      >
        <TokenLogo symbol={value} logoURI={token?.logoURI} address={token?.address} />
        <span className="truncate">{value}</span>
        <ChevronDown size={16} className="flex-shrink-0" style={{ color: 'var(--muted)' }} />
      </button>
    )
  }
  return (
    <div className="relative flex-shrink-0">
      <div className="sw-pill flex items-center gap-2 h-12 pl-2 pr-9 rounded-full font-semibold text-[17px] transition-transform active:scale-95" style={pillStyle}>
        <TokenLogo symbol={value} />
        {value}
      </div>
      <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--muted)' }} />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Choose token"
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      >
        {tokens.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </div>
  )
}

interface AmountCardProps {
  label: string
  value: string
  symbol: string
  tokens: readonly string[]
  onToken: (t: string) => void
  /** Picker mode: shows this token's logo and opens the token list instead of a plain select. */
  token?: { symbol: string; logoURI?: string; address?: string }
  onOpenPicker?: () => void
  /** Present for the "Sell" card; omit for the read-only "Receive" card. */
  onChange?: (v: string) => void
  decimals?: number
  balanceText?: string
  onPct?: (pct: number) => void
  /** Quick-fill buttons, as percentages of the balance. 100 reads MAX. */
  pcts?: readonly number[]
  /** Show a shimmer in place of the number while a price is loading. */
  loading?: boolean
  /** Fade the number (it belongs to an older price). */
  dim?: boolean
  invalid?: boolean
  /** Small line under the number, such as its dollar value. */
  subText?: string
  /** Replaces the token pill, for example with a network picker on the Bridge screen. */
  pill?: ReactNode
  /** Set on the lower card: on narrow screens its top-right selector sits clear of the flip button above it. */
  clearFlip?: boolean
  /** Set on the upper card: on narrow screens its bottom row sits clear of the flip button below it. */
  flipBelow?: boolean
}

export function AmountCard({
  label, value, symbol, tokens, onToken, token, onOpenPicker, onChange, decimals = 6, balanceText, onPct, pcts = [25, 50, 75, 100],
  loading, dim, invalid, subText, pill, clearFlip, flipBelow,
}: AmountCardProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)
  const editable = !!onChange
  // Three or more quick-fill buttons get their own evenly spaced row on narrow screens.
  const rowMode = editable && !!onPct && pcts.length >= 3
  const size = value.length > 14 ? 'text-2xl' : value.length > 9 ? 'text-3xl' : 'text-[40px] leading-none'

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className={`sw-field rounded-[26px] px-5 pb-4 pt-4 ${flipBelow ? 'sw-above-flip' : ''}`}
      data-focus={focused ? 'true' : 'false'}
      data-invalid={invalid ? 'true' : 'false'}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-h-[28px] flex-wrap items-center gap-x-1" onClick={(e) => e.stopPropagation()}>
            <label htmlFor={id} className="text-[17px]" style={{ color: 'var(--muted)' }}>{label}</label>
            {editable && onPct && pcts.map((p) => (
              <button key={p} type="button" onClick={() => onPct(p)} className={`sw-chip ${rowMode ? 'sw-chip-inline' : ''}`}>{p === 100 ? 'MAX' : `${p}%`}</button>
            ))}
          </div>
          <div className="mt-1 flex h-14 items-center">
            {editable ? (
              <input
                id={id}
                ref={inputRef}
                value={value}
                onChange={(e) => {
                  const next = cleanAmountInput(e.target.value, decimals)
                  if (next !== null) onChange(next)
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                placeholder="0"
                aria-label={label}
                className={`sw-amount w-full min-w-0 bg-transparent text-left font-medium tabnum outline-none placeholder:text-[var(--subtle)] ${size}`}
                style={{ color: 'var(--ink)' }}
              />
            ) : loading && !value ? (
              <span className="block h-9 w-36 rounded-xl animate-pulse" style={{ background: 'color-mix(in srgb, var(--ink) 9%, transparent)' }} />
            ) : (
              <output
                id={id}
                className={`sw-amount block w-full truncate text-left font-medium tabnum transition-opacity duration-200 ${size}`}
                style={{ color: value ? 'var(--ink)' : 'var(--subtle)', opacity: dim || loading ? 0.45 : 1 }}
              >
                {value || '0'}
              </output>
            )}
          </div>
        </div>
        <div className={`flex flex-shrink-0 flex-col items-end gap-2 ${clearFlip ? 'sw-clear-flip' : ''}`} style={pill ? undefined : { maxWidth: '52%' }}>
          {pill ?? <TokenPill value={symbol} tokens={tokens} onChange={onToken} token={token} onOpenPicker={onOpenPicker} />}
        </div>
      </div>
      <div className="mt-1 flex min-h-[22px] items-center justify-between gap-3 text-[15px]" style={{ color: 'var(--muted)' }}>
        <span className="tabnum truncate">{subText ?? ''}</span>
        {balanceText && (
          <span className="tabnum inline-flex min-w-0 items-center gap-1.5" style={{ color: 'var(--subtle)' }}>
            <Wallet size={15} className="flex-shrink-0" aria-hidden />
            <span className="truncate">{balanceText}</span>
          </span>
        )}
      </div>
      {rowMode && onPct && (
        <div className="sw-chips-row" onClick={(e) => e.stopPropagation()} role="group" aria-label="Quick amounts">
          {pcts.map((p) => (
            <button key={p} type="button" onClick={() => onPct(p)} className="sw-chip-pill">{p === 100 ? 'MAX' : `${p}%`}</button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Small round button between the two cards. Turns half a turn every time it is pressed. */
export function FlipButton({ onFlip, updown = false, disabled = false }: { onFlip: () => void; updown?: boolean; disabled?: boolean }) {
  const [turns, setTurns] = useState(0)
  return (
    <div className="relative z-10 h-2">
      <motion.button
        type="button"
        aria-label="Swap direction"
        disabled={disabled}
        onClick={() => { setTurns((n) => n + 1); onFlip() }}
        animate={{ rotate: updown ? 0 : turns * 180 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.92 }}
        className="sw-flip absolute left-1/2 top-1/2 -ml-[27px] -mt-[27px] flex h-[54px] w-[54px] items-center justify-center rounded-[18px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
      >
        <ArrowUpDown size={20} strokeWidth={2.2} />
      </motion.button>
    </div>
  )
}

const SLIPPAGE_OPTIONS = [10, 50, 100, 300, 500] as const // basis points: 0.1% to 5%

export function SlippagePicker({ value, onChange }: { value: number; onChange: (bps: number) => void }) {
  return (
    <div>
      <label className="mb-1.5 block text-[15px]">Max slippage</label>
      <div className="sw-seg relative grid grid-cols-5 gap-1 rounded-[18px] p-1">
        {SLIPPAGE_OPTIONS.map((bps) => {
          const active = value === bps
          return (
            <button
              key={bps}
              type="button"
              onClick={() => onChange(bps)}
              className="relative h-10 rounded-[14px] text-[13px] font-semibold transition-colors"
              style={{ color: active ? 'var(--ink)' : 'var(--muted)' }}
            >
              {active && (
                <motion.span
                  layoutId="slippage-active"
                  className="sw-seg-on absolute inset-0 rounded-[14px]"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                />
              )}
              <span className="relative">{bps / 100}%</span>
            </button>
          )
        })}
      </div>
      <AnimatePresence initial={false}>
        {value > 100 && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="text-xs mt-1.5 overflow-hidden"
            style={{ color: 'var(--danger)' }}
          >
            High slippage lets the price move against you before the swap settles.
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Panel that slides open when content appears and closed when it goes away. */
export function Reveal({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="reveal"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.22 }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
