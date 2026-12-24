'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { CctpBridge } from './bridge/CctpBridge'
import { RouteBridge } from './bridge/RouteBridge'
import { LogoTile } from './ui/LogoTile'
import { toneVars } from './dashboard/ui'
import { PageHeader } from './ui/PageHeader'

type TabId = 'routes' | 'circle'

const TABS: { id: TabId; label: string; hint: string }[] = [
  { id: 'routes', label: 'Best route', hint: 'LI.FI · Across · Relay' },
  { id: 'circle', label: 'Circle CCTP', hint: 'Native USDC, 1:1' },
]

/** The routers each tab asks, shown as small chips under the tabs. */
const CHIPS: Record<TabId, { name: string; logo: string }[]> = {
  routes: [
    { name: 'LI.FI', logo: '/routers/lifi.webp' },
    { name: 'Across', logo: '/routers/across.webp' },
    { name: 'Relay', logo: '/routers/relay.webp' },
  ],
  circle: [{ name: 'Circle CCTP', logo: '/circle-mark.svg' }],
}

export function BridgeView() {
  const [tab, setTab] = useState<TabId>('routes')
  return (
    <div className="tone-scope max-w-lg mx-auto px-4 pt-4 pb-8 space-y-4" style={toneVars('indigo')}>
      <PageHeader title="Bridge" />
      <div
        role="tablist"
        aria-label="Bridge route"
        className="grid grid-cols-2 gap-1 p-1.5 rounded-full"
        style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)' }}
      >
        {TABS.map((t) => {
          const active = tab === t.id
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className="relative h-14 min-w-0 px-1 rounded-full flex flex-col items-center justify-center leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
              style={{ color: active ? '#fff' : 'var(--ink)' }}
            >
              {active && (
                <motion.span
                  layoutId="bridge-mode-pill"
                  className="absolute inset-0 rounded-full"
                  style={{ background: 'var(--pill-active, linear-gradient(135deg, #1f3260, #14213d))', boxShadow: '0 10px 22px -10px rgba(20,33,61,0.6)' }}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative max-w-full truncate text-[13px] sm:text-sm font-bold">{t.label}</span>
              <span className="relative max-w-full truncate text-[10px] sm:text-[11px]" style={{ opacity: active ? 0.85 : 0.6 }}>{t.hint}</span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2" aria-label="Routers asked">
        {CHIPS[tab].map((c) => (
          <span
            key={c.name}
            className="inline-flex h-8 items-center gap-1.5 rounded-full pl-1.5 pr-3 text-xs font-semibold"
            style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)', color: 'var(--ink)' }}
          >
            <LogoTile src={c.logo} size={20} />
            {c.name}
          </span>
        ))}
      </div>

      {tab === 'routes' && <RouteBridge />}
      {tab === 'circle' && <CctpBridge />}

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
