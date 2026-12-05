'use client'
import { useState } from 'react'
import { Receipt, Users } from 'lucide-react'
import { formatAddress } from '../../utils/format'
import { messageTime, usdText, type RequestMessage } from '../../lib/chatFormat'
import { openPay } from '../../lib/chatPayEvent'
import { appStore } from '../../store/appStore'

/** A payment request or a split-bill share, with a button that opens the Pay screen filled in. */
export function RequestCard({ req, isMine, createdAt }: { req: RequestMessage; isMine: boolean; createdAt: number }) {
  const { prefill } = req
  // The expiry is a courtesy: it is shown, not enforced, exactly as on the Pay screen.
  const [now] = useState(() => Date.now())
  const expired = !!prefill.expiresAt && prefill.expiresAt < now
  const split = req.kind === 'split'
  const Icon = split ? Users : Receipt
  const payee = prefill.recipient ? (appStore.getProfile(prefill.recipient)?.username || formatAddress(prefill.recipient)) : ''
  const sub = prefill.amount ? usdText(prefill.amount) : ''

  return (
    <div className="c-card w-[min(300px,100%)] rounded-[22px] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--c-chip)', color: 'var(--c-link)' }}>
            <Icon size={18} aria-hidden />
          </span>
          <span className="c-sub truncate text-[13px] font-medium">{split ? 'Split bill' : 'Payment request'}</span>
        </div>
        {expired && <span className="flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ color: 'var(--c-warn)', background: 'var(--c-warn-bg)' }}>Expired</span>}
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="tabnum text-[32px] font-bold leading-none tracking-tight">{prefill.amount ?? 'Any'}</span>
        {prefill.amount && <span className="c-sub text-sm font-semibold">USDC{split ? ' each' : ''}</span>}
      </div>
      <div className="c-sub mt-1.5 text-[13px]">{[sub, prefill.memo].filter(Boolean).join(' · ') || 'Choose the amount when you pay'}</div>
      {payee && <div className="c-sub mt-1 text-[12px]">To {payee}</div>}
      {!isMine && (
        <button type="button" onClick={() => openPay(prefill)} className="c-btn mt-3.5 h-11 w-full rounded-full text-sm font-semibold transition-transform active:scale-[0.98]">
          Pay{prefill.amount ? ` ${prefill.amount} USDC` : ''}
        </button>
      )}
      <div className="c-sub mt-2 text-right text-[11px]">{messageTime(createdAt)}</div>
    </div>
  )
}
