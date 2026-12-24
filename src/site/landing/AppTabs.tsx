'use client'

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export interface AppTab { id: string; label: string; panel: ReactNode }

/**
 * Tabs for the "Inside the app" screens. Every panel stays in the page (inactive ones are hidden), so the
 * words stay readable without scripts. Arrow keys, Home and End move between tabs.
 */
export function AppTabs({ tabs }: { tabs: AppTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? '')
  const buttons = useRef<Array<HTMLButtonElement | null>>([])

  const move = (e: KeyboardEvent, from: number) => {
    const last = tabs.length - 1
    const next = e.key === 'ArrowRight' ? (from === last ? 0 : from + 1)
      : e.key === 'ArrowLeft' ? (from === 0 ? last : from - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1
    if (next < 0) return
    e.preventDefault()
    setActive(tabs[next].id)
    buttons.current[next]?.focus()
  }

  return (
    <div>
      <div role="tablist" aria-label="Inside the app" className="lp-tabs">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => { buttons.current[i] = el }}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => setActive(t.id)}
            onKeyDown={(e) => move(e, i)}
            className="lp-tab site-focus"
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-8">
        {tabs.map((t) => (
          <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={active !== t.id} className="lp-panel">
            {t.panel}
          </div>
        ))}
      </div>
    </div>
  )
}
