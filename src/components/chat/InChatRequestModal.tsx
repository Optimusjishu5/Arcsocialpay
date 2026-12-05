'use client'
import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ExpirySelect } from '../pay/ExpirySelect'
import { fieldClass, fieldLabel, fieldStyle } from '../pay/ShareLinkBox'
import { isValidUsdcAmount } from '../../utils/format'
import { buildRequestPath, splitEqually, MAX_MEMO_LENGTH } from '../../utils/payRequests'
import { buildShareLink } from '../../lib/share'
import { buildRequestMessage } from '../../lib/chatFormat'
import { appStore } from '../../store/appStore'

/** Ask for money in the chat: the message carries a payment link and shows as a request card. */
export function InChatRequestModal({ open, onClose, convId, myAddress }: {
  open: boolean
  onClose: () => void
  convId: string
  myAddress: string
}) {
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState('')
  const [expiresAt, setExpiresAt] = useState<number | undefined>()
  const [busy, setBusy] = useState(false)
  const amountOk = amount.trim() === '' || isValidUsdcAmount(amount)

  async function send() {
    if (!amountOk || busy) return
    setBusy(true)
    try {
      const a = amount.trim()
      const link = await buildShareLink(buildRequestPath(myAddress, a, memo, expiresAt))
      appStore.sendMessage(convId, myAddress, buildRequestMessage(a ? `Payment request: ${a} USDC` : 'Payment request', link))
      setAmount(''); setMemo(''); setExpiresAt(undefined)
      onClose()
    } catch {
      toast.error('Could not send the request. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={() => { if (!busy) onClose() }} title="Request USDC">
      <div className="space-y-4">
        <div>
          <label className={fieldLabel} style={{ color: 'var(--muted)' }}>Amount (optional)</label>
          <div className="relative">
            <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
              placeholder="Leave empty to let them choose" className={`${fieldClass} pr-16 tabnum`} style={fieldStyle} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium" style={{ color: 'var(--muted)' }}>USDC</span>
          </div>
          {!amountOk && <p className="mt-1.5 text-xs" style={{ color: 'var(--danger)' }}>Enter a valid amount (max 6 decimals).</p>}
        </div>
        <div>
          <label className={fieldLabel} style={{ color: 'var(--muted)' }}>What is it for? (optional)</label>
          <input type="text" value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={MAX_MEMO_LENGTH}
            placeholder="Dinner, rent, tickets..." className={fieldClass} style={fieldStyle} />
        </div>
        <ExpirySelect onChange={setExpiresAt} />
        <Button className="w-full" size="lg" onClick={() => void send()} disabled={!amountOk || busy}>Send request</Button>
      </div>
    </Modal>
  )
}

/** Split a bill in the chat: each share is sent as a payment card with its own Pay button. */
export function InChatSplitModal({ open, onClose, convId, myAddress, defaultPeople }: {
  open: boolean
  onClose: () => void
  convId: string
  myAddress: string
  defaultPeople: number
}) {
  const [total, setTotal] = useState('')
  const [people, setPeople] = useState(Math.min(50, Math.max(2, defaultPeople)))
  const [memo, setMemo] = useState('')
  const [expiresAt, setExpiresAt] = useState<number | undefined>()
  const [busy, setBusy] = useState(false)
  const totalOk = isValidUsdcAmount(total)
  const split = totalOk ? splitEqually(total, people) : null

  async function send() {
    if (!split || busy) return
    setBusy(true)
    try {
      const link = await buildShareLink(buildRequestPath(myAddress, split.shareText, memo, expiresAt, 'split'))
      const label = `Split bill: ${total.trim()} USDC between ${people}, ${split.shareText} USDC each`
      appStore.sendMessage(convId, myAddress, buildRequestMessage(label, link))
      setTotal(''); setMemo(''); setExpiresAt(undefined)
      onClose()
    } catch {
      toast.error('Could not send the split. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={() => { if (!busy) onClose() }} title="Split a bill">
      <div className="space-y-4">
        <div>
          <label className={fieldLabel} style={{ color: 'var(--muted)' }}>Total you paid</label>
          <div className="relative">
            <input type="text" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)}
              placeholder="0.00" className={`${fieldClass} h-14 pr-16 text-xl font-semibold tabnum`} style={fieldStyle} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium" style={{ color: 'var(--muted)' }}>USDC</span>
          </div>
          {total.trim() !== '' && !totalOk && <p className="mt-1.5 text-xs" style={{ color: 'var(--danger)' }}>Enter a valid amount (max 6 decimals).</p>}
        </div>
        <div>
          <label className={fieldLabel} style={{ color: 'var(--muted)' }}>People splitting (including you)</label>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setPeople((p) => Math.max(2, p - 1))} aria-label="Fewer people" className="flex h-11 w-11 items-center justify-center rounded-xl" data-ti=""><Minus size={16} /></button>
            <span className="display w-12 text-center text-2xl font-bold tabnum" style={{ color: 'var(--ink)' }}>{people}</span>
            <button type="button" onClick={() => setPeople((p) => Math.min(50, p + 1))} aria-label="More people" className="flex h-11 w-11 items-center justify-center rounded-xl" data-ti=""><Plus size={16} /></button>
          </div>
        </div>
        {split && (
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Everyone else pays <b className="tabnum" style={{ color: 'var(--ink)' }}>{split.shareText} USDC</b>. You cover <span className="tabnum">{split.organiserText} USDC</span>.
          </p>
        )}
        <div>
          <label className={fieldLabel} style={{ color: 'var(--muted)' }}>What was it for? (optional)</label>
          <input type="text" value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={MAX_MEMO_LENGTH}
            placeholder="Dinner, tickets, taxi..." className={fieldClass} style={fieldStyle} />
        </div>
        <ExpirySelect onChange={setExpiresAt} />
        <Button className="w-full" size="lg" onClick={() => void send()} disabled={!split || busy}>Send split</Button>
      </div>
    </Modal>
  )
}
