'use client'

import { useEffect, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import { AiChatPanel } from './AiChatPanel'

/** Floating SocialPay AI button on every screen except the AI page itself. */
export function AiFab() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open SocialPay AI"
          className="fixed z-50 right-4 md:right-6 bottom-[calc(var(--bottomnav-h)+12px)] md:bottom-6 w-14 h-14 rounded-full inline-flex items-center justify-center"
          style={{ background: 'var(--accent)', color: 'var(--bg, #fff)', boxShadow: '0 14px 30px -10px rgba(8,20,40,0.5)' }}
        >
          <Sparkles size={22} aria-hidden />
        </button>
      )}
      {open && (
        <div
          role="dialog"
          aria-label="SocialPay AI"
          className="fixed z-50 inset-x-0 bottom-0 top-14 md:inset-x-auto md:top-auto md:right-6 md:bottom-6 md:w-[420px] md:h-[640px] flex flex-col rounded-t-3xl md:rounded-3xl p-4"
          style={{ background: 'var(--bg, #fff)', border: '1px solid var(--border)', boxShadow: '0 30px 70px -20px rgba(8,20,40,0.55)' }}
        >
          <div className="flex items-center justify-between mb-2">
            <p className="display font-bold flex items-center gap-2" style={{ color: 'var(--ink)' }}>
              <Sparkles size={18} aria-hidden /> SocialPay AI
            </p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close SocialPay AI"
              className="w-11 h-11 rounded-xl inline-flex items-center justify-center" style={{ color: 'var(--muted)' }}>
              <X size={20} aria-hidden />
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <AiChatPanel compact />
          </div>
        </div>
      )}
    </>
  )
}
