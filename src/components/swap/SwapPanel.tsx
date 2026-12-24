'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowUpDown, ChevronDown } from 'lucide-react'
import { TokenLogo } from './TokenLogo'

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
  const pillStyle = { background: 'var(--surface-strong)', border: '1px solid var(--border-strong)', color: 'var(--ink)' }
  // Picker mode: opens the searchable token list with logos and balances.
  if (onOpenPicker) {
    return (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onOpenPicker() }}
        aria-label={`Choose token, ${value} selected`}
        aria-haspopup="dialog"
        className="flex items-center gap-2 h-12 pl-2 pr-3 rounded-full font-semibold text-base transition-transform active:scale-95 flex-shrink-0 max-w-[48%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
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
      <div className="flex items-center gap-2 h-12 pl-2 pr-9 rounded-full font-semibold text-base transition-transform active:scale-95" style={pillStyle}>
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
}

export function AmountCard({
  label, value, symbol, tokens, onToken, token, onOpenPicker, onChange, decimals = 6, balanceText, onPct, pcts = [25, 50, 100],
  loading, dim, invalid, subText, pill,
}: AmountCardProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)
  const editable = !!onChange
  const size = value.length > 14 ? 'text-2xl' : value.length > 9 ? 'text-3xl' : 'text-4xl'

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className="rounded-[28px] p-4 transition-all duration-200"
      style={{
        background: 'var(--field-bg, color-mix(in srgb, var(--tone-from, #7cc4f2) 7%, var(--surface-muted)))',
        border: `1.5px solid ${invalid ? 'var(--danger)' : focused ? 'var(--tone-to)' : 'color-mix(in srgb, var(--tone-to, #2e84c8) 14%, var(--border))'}`,
        boxShadow: focused ? '0 0 0 4px color-mix(in srgb, var(--tone-from, #7cc4f2) 28%, transparent)' : 'none',
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-2 min-h-[28px]">
        <label htmlFor={id} className="text-sm font-semibold" style={{ color: 'var(--ink-2)' }}>{label}</label>
        <div className="flex items-center gap-1.5 min-w-0" onClick={(e) => e.stopPropagation()}>
          {balanceText && <span className="text-sm tabnum mr-1 truncate" style={{ color: 'var(--muted)' }}>{balanceText}</span>}
          {editable && onPct && pcts.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPct(p)}
              data-chip=""
              className="h-7 px-2.5 rounded-full text-[11px] font-semibold"
            >
              {p === 100 ? 'MAX' : `${p}%`}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        {pill ?? <TokenPill value={symbol} tokens={tokens} onChange={onToken} token={token} onOpenPicker={onOpenPicker} />}
        <div className="flex-1 min-w-0 h-14 flex flex-col items-end justify-center">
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
              placeholder="0.00"
              aria-label={label}
              className={`w-full bg-transparent outline-none font-semibold tabnum text-right placeholder:text-[var(--subtle)] ${size}`}
              style={{ color: 'var(--ink)', letterSpacing: '-0.02em' }}
            />
          ) : loading && !value ? (
            <span className="block h-9 w-32 rounded-xl animate-pulse" style={{ background: 'color-mix(in srgb, var(--tone-from) 22%, var(--surface-strong))' }} />
          ) : (
            <output
              id={id}
              className={`block w-full truncate text-right font-semibold tabnum transition-opacity duration-200 ${size}`}
              style={{ color: value ? 'var(--ink)' : 'var(--subtle)', opacity: dim || loading ? 0.45 : 1, letterSpacing: '-0.02em' }}
            >
              {value || '0.00'}
            </output>
          )}
          {subText && <span className="text-[11px] tabnum" style={{ color: 'var(--muted)' }}>{subText}</span>}
        </div>
      </div>
    </div>
  )
}

/** Small round button between the two cards. Turns half a turn every time it is pressed. */
export function FlipButton({ onFlip, updown = false, disabled = false }: { onFlip: () => void; updown?: boolean; disabled?: boolean }) {
  const [turns, setTurns] = useState(0)
  return (
    <div className="relative z-10 flex justify-center -my-4">
      <motion.button
        type="button"
        aria-label="Swap direction"
        disabled={disabled}
        onClick={() => { setTurns((n) => n + 1); onFlip() }}
        animate={{ rotate: updown ? 0 : turns * 180 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.9 }}
        className="w-10 h-10 rounded-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
        style={{
          background: 'color-mix(in srgb, var(--tone-from, #7cc4f2) 22%, var(--surface-strong))',
          color: 'var(--tone-to)',
          border: '4px solid var(--surface-strong)',
          boxShadow: '0 8px 18px -10px var(--tone-glow)',
        }}
      >
        {updown ? <ArrowUpDown size={17} strokeWidth={2.4} /> : <ArrowDown size={16} strokeWidth={2.6} />}
      </motion.button>
    </div>
  )
}

const SLIPPAGE_OPTIONS = [10, 50, 100, 300, 500] as const // basis points: 0.1% to 5%

export function SlippagePicker({ value, onChange }: { value: number; onChange: (bps: number) => void }) {
  return (
    <div>
      <label className="text-xs font-semibold uppercase tracking-wider mb-1.5 block">Max slippage</label>
      <div className="relative grid grid-cols-5 gap-1 p-1 rounded-full" style={{ background: 'var(--inner-soft, var(--surface-muted))', border: '1px solid var(--border)' }}>
        {SLIPPAGE_OPTIONS.map((bps) => {
          const active = value === bps
          return (
            <button
              key={bps}
              type="button"
              onClick={() => onChange(bps)}
              className="relative h-10 rounded-xl text-xs font-semibold transition-colors"
              style={{ color: active ? '#fff' : 'var(--muted)' }}
            >
              {active && (
                <motion.span
                  layoutId="slippage-active"
                  className="absolute inset-0 rounded-xl"
                  style={{ background: 'linear-gradient(135deg, var(--tone-from), var(--tone-to))', boxShadow: '0 8px 16px -10px var(--tone-glow)' }}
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
