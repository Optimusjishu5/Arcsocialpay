'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { BestPriceView } from './swap/BestPriceView'
import { AnyTokenView } from './swap/AnyTokenView'
import { CircleSwap } from './swap/CircleSwap'
import { toneVars } from './dashboard/ui'
import { PageHeader } from './ui/PageHeader'
import { useAchswapAvailable } from '../hooks/useAchswapAvailable'

type Mode = 'best' | 'any' | 'circle'

const MODES: { id: Mode; title: string; hint: string }[] = [
  { id: 'best', title: 'Best price', hint: '' },
  { id: 'any', title: 'Any token', hint: 'LI.FI routing' },
  { id: 'circle', title: 'Circle swap', hint: 'Stablecoins' },
]

export function SwapView() {
  const [mode, setMode] = useState<Mode>('best')
  // The tab says how many routers are really compared: AchSwap counts only when it is set up on the server.
  const achswap = useAchswapAvailable()
  const hintFor = (m: { id: Mode; hint: string }) => (m.id === 'best' ? (achswap ? 'Compare 3 routers' : 'Compare 2 routers') : m.hint)

  return (
    <div className="tone-scope max-w-lg mx-auto px-4 pt-4 pb-8 space-y-4" style={toneVars('indigo')}>
      <PageHeader title="Swap" />
      <div
        role="tablist"
        aria-label="Swap mode"
        className="grid grid-cols-3 gap-1 p-1.5 rounded-full"
        style={{ background: 'color-mix(in srgb, var(--ink, #111) 4.6%, var(--surface-strong))', border: '1px solid var(--border)' }}
      >
        {MODES.map((m) => {
          const active = mode === m.id
          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={active}
              onClick={() => setMode(m.id)}
              className="relative h-14 min-w-0 px-1 rounded-full flex flex-col items-center justify-center leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
              style={{ color: active ? 'var(--ink)' : 'var(--muted)' }}
            >
              {active && (
                <motion.span
                  layoutId="swap-mode-pill"
                  className="absolute inset-0 rounded-full"
                  style={{ background: 'var(--surface-strong, #fff)', border: '1px solid var(--border)', boxShadow: '0 1px 2px rgba(20,24,40,0.08), 0 8px 18px -10px rgba(20,24,40,0.3)' }}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative max-w-full truncate text-[13px] sm:text-sm font-bold">{m.title}</span>
              <span className="relative max-w-full truncate text-[10px] sm:text-[11px]" style={{ opacity: active ? 0.85 : 0.6 }}>{hintFor(m)}</span>
            </button>
          )
        })}
      </div>

      {mode === 'best' && <BestPriceView key="best" />}
      {mode === 'any' && <AnyTokenView key="any" />}
      {mode === 'circle' && <CircleSwap key="circle" />}

      {/* Network notice, kept below the card and its notes. */}
      <div className="flex justify-center pt-2">
        <span
          className="inline-flex items-center gap-2 h-9 px-4 rounded-full text-sm font-semibold"
          style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)', color: 'var(--tone-text, var(--ink))' }}
        >
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--success)' }} aria-hidden />
          Arc Mainnet · real funds, real fees
        </span>
      </div>
    </div>
  )
}
