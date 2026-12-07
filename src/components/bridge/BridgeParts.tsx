'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Reveal } from '../swap/SwapPanel'

/** "Send to a different address": a quiet row that opens an address box, the same on both bridge tabs. */
export function RecipientRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(value !== '')
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] rounded-xl"
        style={{ color: 'var(--muted)' }}
      >
        <span>Send to a different address</span>
        <ChevronDown size={16} aria-hidden style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>
      <Reveal show={open}>
        <div className="px-1 pb-2 pt-1">
          <input
            value={value}
            onChange={(e) => onChange(e.target.value.trim())}
            placeholder="0x... (defaults to your wallet)"
            aria-label="Recipient address"
            autoComplete="off"
            spellCheck={false}
            className="mono h-12 w-full rounded-2xl px-4 text-sm outline-none focus:ring-2 focus:ring-[var(--focus)]"
            style={{ background: 'var(--surface-strong)', border: '1px solid var(--border-strong)', color: 'var(--ink)' }}
          />
        </div>
      </Reveal>
    </div>
  )
}
