'use client'

import { Sparkles } from 'lucide-react'
import { AiChatPanel } from './ai/AiChatPanel'

/** The full-screen SocialPay AI page (/ai). */
export function AiView() {
  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-4">
      <div className="flex items-center gap-3 mb-3">
        <span className="w-10 h-10 rounded-xl inline-flex items-center justify-center" style={{ background: 'var(--surface-muted)', color: 'var(--accent)' }}>
          <Sparkles size={20} aria-hidden />
        </span>
        <div>
          <h1 className="display text-xl font-bold" style={{ color: 'var(--ink)' }}>SocialPay AI</h1>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>Prepares payments on Arc Mainnet. You review and sign in your wallet.</p>
        </div>
      </div>
      <AiChatPanel />
    </div>
  )
}
