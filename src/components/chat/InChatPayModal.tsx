'use client'
import { useState, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import { isAddress } from 'viem'
import { useWaitForTransactionReceipt } from 'wagmi'
import { useUsdcBalance, useSendUsdc, ARC_CHAIN_ID, USDC_ADDRESS } from '../../hooks/useArcWallet'
import { useSocialPay } from '../../hooks/useSocialPay'
import { appStore } from '../../store/appStore'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { TxSpinner } from '../ui/TxStatusBadge'
import { formatAddress, parseOnchainError, ZERO_ADDRESS, AMOUNT_REGEX } from '../../utils/format'
import type { PaymentMessage } from '../../types/index'

export function getBlockedRecipientReason(recipient: string, myAddress: string): string | null {
  const lower = recipient.toLowerCase()
  if (lower === ZERO_ADDRESS.toLowerCase()) return 'Cannot send to the zero address (0x000...000)'
  if (lower === USDC_ADDRESS.toLowerCase()) return 'Cannot send to the USDC contract address'
  if (lower === myAddress.toLowerCase()) return 'Cannot send to yourself'
  return null
}

// ── In-Chat Pay Modal ──────────────────────────────────────────────────────

export function InChatPayModal({ open, onClose, convId, myAddress, recipient }: {
  open: boolean
  onClose: () => void
  convId: string
  myAddress: string
  recipient: string
}) {
  const { display: balanceDisplay, raw: balanceRaw, refetch } = useUsdcBalance(myAddress as `0x${string}`)
  const { send, hash, isPending, isConfirming, isError, error, reset } = useSendUsdc()
  // ArcSocialPay contract path — always active (the deployed address is the default).
  const sp = useSocialPay()
  const useContract = sp.isConfigured
  const activeHash = useContract ? sp.actionHash : hash
  const [amount, setAmount] = useState('')
  const [localError, setLocalError] = useState('')
  const [receiptFailed, setReceiptFailed] = useState(false)
  const pendingHashRef = useRef<string | null>(null)
  // Snapshot recipient/amount at handleSend time so the effects below don't
  // close over stale values if the user edits inputs while pending.
  const paySnapshotRef = useRef<{ amount: string; recipient: string; convId: string; myAddress: string } | null>(null)

  // Independent receipt read — isSuccess alone only means "receipt fetched".
  // Direct-path only; the contract path reads sp.actionReceipt instead.
  const { data: receipt, isError: isReceiptError } = useWaitForTransactionReceipt({ hash })
  const activeReceipt = useContract ? sp.actionReceipt : receipt

  // H1: record pending as soon as we have a hash (don't wait for confirmation).
  useEffect(() => {
    if (activeHash && pendingHashRef.current !== activeHash) {
      pendingHashRef.current = activeHash
      const snap = paySnapshotRef.current ?? { amount, recipient, convId, myAddress }
      const payTx: PaymentMessage = {
        txHash: activeHash,
        amount: snap.amount,
        sender: snap.myAddress,
        recipient: snap.recipient,
        status: 'pending',
        chainId: ARC_CHAIN_ID,
      }
      appStore.sendMessage(snap.convId, snap.myAddress, `Sent ${snap.amount} USDC`, undefined, payTx)
      refetch().catch(() => toast.error('Failed to refresh balance'))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeHash])

  // H1: flip pending -> confirmed only on receipt.status === 'success', else failed.
  useEffect(() => {
    if (!activeHash) return
    const snapConvId = paySnapshotRef.current?.convId ?? convId
    if (activeReceipt?.status === 'success') {
      appStore.updatePaymentMessageStatus(snapConvId, activeHash, 'confirmed')
      refetch().catch(() => toast.error('Failed to refresh balance'))
      setReceiptFailed(false)
      // defer non-setState calls to avoid cascade render warning
      setTimeout(() => { onClose(); reset(); sp.reset(); setAmount(''); setLocalError(''); pendingHashRef.current = null; paySnapshotRef.current = null }, 0)
    } else if (activeReceipt?.status === 'reverted' || (!useContract && isReceiptError)) {
      appStore.updatePaymentMessageStatus(snapConvId, activeHash, 'failed')
      setReceiptFailed(true)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeReceipt, useContract, isReceiptError, activeHash])

  function handleSend() {
    // M4: block double-submit.
    if (isPending || isConfirming || sp.isBusy) return
    setLocalError('')
    setReceiptFailed(false)
    // M8: recipient + self checks (also guards zero / USDC contract).
    if (!isAddress(recipient)) { setLocalError('Invalid recipient address'); return }
    const blocked = getBlockedRecipientReason(recipient, myAddress)
    if (blocked) { setLocalError(blocked); return }
    // H3: strict format first (empty, negative, >6 decimals, non-numeric).
    const trimmed = amount.trim()
    if (!trimmed || !AMOUNT_REGEX.test(trimmed)) {
      if (!trimmed || isNaN(parseFloat(trimmed)) || parseFloat(trimmed) <= 0) {
        setLocalError('Enter a valid amount')
      } else {
        setLocalError('Too many decimal places (max 6)')
      }
      return
    }
    const n = parseFloat(trimmed)
    if (n <= 0) { setLocalError('Enter a valid amount'); return }
    const bal = Number(balanceRaw) / 1_000_000
    if (n > bal) { setLocalError('Insufficient balance'); return }
    paySnapshotRef.current = { amount: trimmed, recipient, convId, myAddress }
    // Contract path: approve (if needed) then ArcSocialPay.pay(recipient, raw, '').
    // Chat text stays off-chain; the receipt effects above handle both paths.
    if (useContract) {
      try {
        void sp.requestPay(recipient, trimmed, '')
      } catch (e) {
        setLocalError(parseOnchainError(e))
      }
      return
    }
    try {
      void send(recipient as `0x${string}`, trimmed)
    } catch (e) {
      setLocalError(parseOnchainError(e))
    }
  }

  const baseErr = isError ? parseOnchainError(error) : ''
  const contractErr = useContract && sp.error ? parseOnchainError(sp.error) : ''
  const errMsg = localError || (receiptFailed ? 'Transaction failed onchain (reverted).' : contractErr || baseErr)
  const busyText = useContract
    ? sp.status === 'approving'
      ? 'Approve in wallet...'
      : sp.status === 'sending'
        ? 'Confirm in wallet...'
        : 'Confirming...'
    : isPending
      ? 'Confirm in wallet...'
      : 'Confirming...'
  const busy = useContract ? sp.isBusy : (isPending || isConfirming)

  return (
    <Modal open={open} onClose={() => { if (!busy) { onClose(); reset(); sp.reset(); setAmount(''); setLocalError('') } }} title="Send USDC in Chat">
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3 rounded-xl" style={{ background: 'var(--surface-muted)' }}>
          <Avatar address={recipient} size={36} />
          <div>
            <div className="text-xs font-medium" style={{ color: 'var(--muted)' }}>To</div>
            <div className="font-semibold text-sm" style={{ color: 'var(--ink)' }}>{formatAddress(recipient)}</div>
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Amount</label>
            <span className="text-xs" style={{ color: 'var(--muted)' }}>Bal: {balanceDisplay} USDC</span>
          </div>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            min="0"
            step="0.01"
            disabled={isPending || isConfirming}
            className="w-full h-12 rounded-xl px-4 text-xl tabnum font-bold outline-none focus:ring-2 focus:ring-[var(--focus)]"
            data-ti=""
          />
        </div>
        {errMsg && (
          <div className="flex items-start gap-2 p-3 rounded-xl" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
            <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
            <span className="text-sm">{errMsg}</span>
          </div>
        )}
        {(busy) ? (
          <div className="flex justify-center py-2">
            <TxSpinner text={busyText} />
          </div>
        ) : (
          <Button className="w-full" size="lg" onClick={handleSend} disabled={!amount.trim() || busy}>
            Send {amount || '0'} USDC
          </Button>
        )}
      </div>
    </Modal>
  )
}
