'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { AiChatPanel } from './AiChatPanel'
import { RobotIcon } from './RobotIcon'
import { useFabAvoidance } from '../../hooks/useFabAvoidance'

const SEEN_KEY = 'socialpay:ai-fab-seen:v1'

/** Floating SocialPay AI button on every screen except the AI page itself. */
export function AiFab() {
  const [open, setOpen] = useState(false)
  const fabRef = useRef<HTMLButtonElement>(null)

  // While the chat is open the button is gone, so its animations are paused with it.
  useFabAvoidance(fabRef, !open)

  // First visit only: pulse the border twice, then remember that it was shown.
  useEffect(() => {
    if (open) return
    const el = fabRef.current
    if (!el) return
    try {
      if (localStorage.getItem(SEEN_KEY)) return
      localStorage.setItem(SEEN_KEY, '1')
    } catch {
      return
    }
    el.classList.add('ai-fab--intro')
  }, [open])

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
          ref={fabRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open SocialPay AI"
          className="ai-fab"
        >
          <span className="ai-fab-body">
            <RobotIcon size={40} animated />
          </span>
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
              <RobotIcon size={26} /> SocialPay AI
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
