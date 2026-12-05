'use client'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { useTransactionReceipt } from 'wagmi'
import { ARC_CHAIN_ID } from '../../hooks/useArcWallet'
import { ExplorerLinks } from '../ui/ExplorerLinks'
import { feeFromReceipt, feeText, messageTime, shortHash, usdText } from '../../lib/chatFormat'
import type { PaymentMessage } from '../../types/index'

const BADGE = {
  confirmed: { label: 'Confirmed', color: 'var(--c-ok)', bg: 'var(--c-ok-bg)' },
  pending: { label: 'Pending', color: 'var(--c-warn)', bg: 'var(--c-warn-bg)' },
  failed: { label: 'Failed', color: 'var(--c-bad)', bg: 'var(--c-bad-bg)' },
} as const

/** A payment in the chat: direction, status, the amount, its value and fee, and the receipt. */
export function PaymentCard({ paymentTx, isMine, createdAt }: { paymentTx: PaymentMessage; isMine: boolean; createdAt: number }) {
  const badge = BADGE[paymentTx.status] ?? BADGE.pending
  const chainId = paymentTx.chainId || ARC_CHAIN_ID
  // The real fee, once the receipt is there. Nothing is shown until then.
  const receipt = useTransactionReceipt({
    hash: paymentTx.txHash as `0x${string}`,
    chainId: ARC_CHAIN_ID,
    query: { enabled: paymentTx.status === 'confirmed' && chainId === ARC_CHAIN_ID && /^0x[0-9a-fA-F]{64}$/.test(paymentTx.txHash) },
  }).data
  const fee = receipt ? feeText(feeFromReceipt(receipt.gasUsed, receipt.effectiveGasPrice)) : ''
  const sub = [usdText(paymentTx.amount), fee].filter(Boolean).join(' · ')
  const Icon = isMine ? ArrowUpRight : ArrowDownLeft

  return (
    <div className="c-card w-[min(300px,100%)] rounded-[22px] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full"
            style={isMine ? { background: 'var(--c-chip)', color: 'var(--c-link)' } : { background: 'var(--c-ok-bg)', color: 'var(--c-ok)' }}>
            <Icon size={18} strokeWidth={2.25} aria-hidden />
          </span>
          <span className="c-sub truncate text-[13px] font-medium">{isMine ? 'Payment sent' : 'Payment received'}</span>
        </div>
        <span className="flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ color: badge.color, background: badge.bg }}>{badge.label}</span>
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="tabnum text-[32px] font-bold leading-none tracking-tight">{isMine ? '−' : '+'}{paymentTx.amount}</span>
        <span className="c-sub text-sm font-semibold">USDC</span>
      </div>
      {sub && <div className="c-sub mt-1.5 text-[13px]">{sub}</div>}
      <div className="mt-3.5 flex items-center justify-between gap-3 border-t pt-2.5" style={{ borderColor: 'var(--c-border)', borderTopWidth: 0.5 }}>
        <span className="c-sub mono min-w-0 truncate text-[12px]">Tx {shortHash(paymentTx.txHash)}</span>
        <ExplorerLinks hash={paymentTx.txHash} chainId={chainId} variant="label" className="flex-shrink-0 justify-end" />
      </div>
      <div className="c-sub mt-0.5 text-right text-[11px]">{messageTime(createdAt)}</div>
    </div>
  )
}
