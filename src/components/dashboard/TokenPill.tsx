'use client'

// The token pill on the balance card. Tapping it opens a small menu with USDC, EURC and cirBTC and the
// wallet's balance of each. The menu is drawn on the page itself (a portal), because the card clips its content.

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { BALANCE_TOKENS, type BalanceToken, type BalanceTokenSymbol } from '../../lib/balanceTokens'

export interface MenuBalance { text: string; state: 'ok' | 'loading' | 'error' }

export function TokenIcon({ token, size }: { token: BalanceToken; size: number }) {
  if (token.symbol === 'USDC') return <TokenUSDC variant="branded" size={size} />
  return <img src={token.logo} alt="" width={size} height={size} className="rounded-full flex-shrink-0" style={{ width: size, height: size }} decoding="async" />
}

interface Props {
  selected: BalanceTokenSymbol
  balances: Record<BalanceTokenSymbol, MenuBalance>
  onSelect: (symbol: BalanceTokenSymbol) => void
  onOpenChange?: (open: boolean) => void
}

export function TokenPill({ selected, balances, onSelect, onOpenChange }: Props) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; minWidth: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const current = BALANCE_TOKENS.find((t) => t.symbol === selected) ?? BALANCE_TOKENS[0]

  const set = useCallback((v: boolean) => { setOpen(v); onOpenChange?.(v) }, [onOpenChange])

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.max(r.width, 260)
    const left = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - width - 8))
    setPos({ top: r.bottom + 8, left, minWidth: width })
  }, [])

  useLayoutEffect(() => { if (open) place() }, [open, place])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (menu.current?.contains(t) || btn.current?.contains(t)) return
      set(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { set(false); btn.current?.focus() } }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, place, set])

  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={() => set(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Balance token: ${current.symbol}. Change token`}
        className="inline-flex items-center gap-1.5 h-8 pl-1.5 pr-2 rounded-full text-sm font-semibold transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.22)', color: '#fff' }}
      >
        <TokenIcon token={current} size={20} />
        {current.symbol}
        <ChevronDown size={14} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && pos && typeof document !== 'undefined' && createPortal(
        <div
          ref={menu}
          id={menuId}
          role="listbox"
          aria-label="Choose the token to show"
          className="fixed z-[70] rounded-2xl p-1.5"
          style={{
            top: pos.top, left: pos.left, minWidth: pos.minWidth, maxWidth: 'calc(100vw - 16px)',
            background: 'var(--sheet-bg, var(--surface-strong))', border: '1px solid var(--border)', color: 'var(--ink)',
            boxShadow: '0 24px 48px -16px rgba(15,27,51,0.35)',
          }}
        >
          {BALANCE_TOKENS.map((t) => {
            const b = balances[t.symbol]
            const active = t.symbol === selected
            return (
              <button
                key={t.symbol}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => { onSelect(t.symbol); set(false); btn.current?.focus() }}
                className="w-full flex items-center gap-3 min-h-12 px-3 py-2 rounded-xl text-left transition-colors hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                style={{ background: active ? 'var(--surface-muted)' : 'transparent' }}
              >
                <TokenIcon token={t} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-tight">{t.symbol}</span>
                  <span className="block text-xs leading-tight" style={{ color: 'var(--muted)' }}>{t.name}</span>
                </span>
                {b.state === 'loading'
                  ? <span className="h-4 w-14 rounded-md animate-pulse" style={{ background: 'var(--surface-muted)' }} aria-label="Loading balance" />
                  : <span className="text-sm font-semibold tabnum" style={{ color: b.state === 'error' ? 'var(--muted)' : 'var(--ink)' }}>{b.text}</span>}
                {active && <Check size={16} aria-hidden style={{ color: 'var(--accent)' }} />}
              </button>
            )
          })}
        </div>,
        document.body,
      )}
    </>
  )
}
