'use client'

import { ExternalLink, ShieldCheck, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { ARC_CHAIN_ID } from '../../chains'
import type { ProposalEntry } from '../../lib/ai/chatStore'
import type { SocialPayStatus } from '../../hooks/useSocialPay'
import { formatAddress } from '../../utils/format'

interface Props {
  entry: ProposalEntry
  /** Present only while this card's payment is the one in progress. */
  live?: { status: SocialPayStatus; explorerUrl?: string }
  refusal?: string
  busyElsewhere: boolean
  onConfirm: () => void
  onCancel: () => void
}

const STEP_TEXT: Partial<Record<SocialPayStatus, string>> = {
  checking: 'Checking your USDC approval',
  approving: 'Approve USDC for the SocialPay contract in your wallet',
  sending: 'Confirm the payment in your wallet',
  confirming: 'Waiting for the Arc network to confirm',
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2" style={{ borderTop: '1px solid var(--border)' }}>
      <dt className="text-xs font-medium flex-shrink-0 pt-0.5" style={{ color: 'var(--muted)' }}>{label}</dt>
      <dd className="text-sm text-right min-w-0 break-words" style={{ color: 'var(--ink)' }}>{children}</dd>
    </div>
  )
}

export function ProposalCard({ entry, live, refusal, busyElsewhere, onConfirm, onCancel }: Props) {
  const p = entry.proposal
  const inProgress = !!live && live.status !== 'idle' && live.status !== 'done' && live.status !== 'error'
  const txUrl = entry.txHash ? buildTxExplorerUrl(ARC_CHAIN_ID, entry.txHash) : live?.explorerUrl
  const pending = entry.status === 'pending'

  return (
    <section
      aria-label="Payment preview"
      className="rounded-2xl p-4 mt-2 w-full"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: '0 10px 30px -16px rgba(8,20,40,0.35)' }}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase" style={{ color: 'var(--muted)', letterSpacing: '0.08em' }}>Preview, not sent</p>
          <p className="display text-2xl font-bold tabular-nums mt-0.5" style={{ color: 'var(--ink)' }}>{p.amount} <span className="text-base font-semibold">{p.token}</span></p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--muted)' }}>
          <ShieldCheck size={13} aria-hidden /> You sign
        </span>
      </div>

      <dl className="mt-3">
        <Row label="Action">Send USDC</Row>
        <Row label="To"><span className="mono break-all text-xs">{p.recipient}</span></Row>
        <Row label="Token">USDC (6 decimals)</Row>
        <Row label="Network">{p.chain}, chain {p.chainId}</Row>
        <Row label="Via">ArcSocialPay contract <span className="mono text-xs">{formatAddress(p.contract)}</span></Row>
        {p.memo && <Row label="Note">{p.memo}</Row>}
        <Row label="Fees"><span className="text-xs">{p.feeNote}</span></Row>
      </dl>
      <p className="text-xs mt-2 text-pretty" style={{ color: 'var(--muted)' }}>{p.gasNote}</p>

      {pending && !inProgress && (
        <div className="flex flex-col sm:flex-row gap-2 mt-4">
          <button
            type="button"
            onClick={onConfirm}
            disabled={busyElsewhere}
            className="min-h-[44px] px-5 rounded-xl text-sm font-semibold disabled:opacity-50"
            style={{ background: 'var(--accent)', color: 'var(--bg, #fff)' }}
          >
            Confirm in wallet
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={busyElsewhere}
            className="min-h-[44px] px-5 rounded-xl text-sm font-semibold disabled:opacity-50"
            style={{ background: 'transparent', color: 'var(--ink)', border: '1px solid var(--border)' }}
          >
            Cancel
          </button>
        </div>
      )}

      {pending && inProgress && live && (
        <p className="flex items-center gap-2 mt-4 text-sm" role="status" style={{ color: 'var(--ink)' }}>
          <Loader2 size={16} className="animate-spin flex-shrink-0" aria-hidden />
          {STEP_TEXT[live.status] ?? 'Working'}
        </p>
      )}

      {refusal && pending && (
        <p className="flex items-start gap-2 mt-3 text-sm" role="alert" style={{ color: 'var(--danger)' }}>
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" aria-hidden /> {refusal}
        </p>
      )}

      {entry.status === 'confirmed' && (
        <p className="flex items-center gap-2 mt-4 text-sm font-medium" role="status" style={{ color: 'var(--success)' }}>
          <CheckCircle2 size={16} aria-hidden /> Confirmed onchain
          {txUrl && (
            <a href={txUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline ml-1">
              View <ExternalLink size={12} aria-hidden />
            </a>
          )}
        </p>
      )}
      {entry.status === 'failed' && (
        <p className="flex items-start gap-2 mt-4 text-sm" role="alert" style={{ color: 'var(--danger)' }}>
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" aria-hidden /> {entry.error ?? 'The payment did not go through.'} Nothing was sent.
        </p>
      )}
      {entry.status === 'cancelled' && <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>Cancelled. Nothing was sent.</p>}
      {entry.status === 'expired' && <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>This preview expired. Ask again for a fresh one. Nothing was sent.</p>}
    </section>
  )
}
