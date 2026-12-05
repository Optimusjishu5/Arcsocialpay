'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, BadgeCheck, DollarSign, Plus, Reply, Send, Users, X } from 'lucide-react'
import { Avatar } from '../ui/Avatar'
import { appStore, useProfile } from '../../store/appStore'
import { formatAddress, isSameAddress } from '../../utils/format'
import { withDayChips } from '../../lib/chatFormat'
import { MessageBubble } from './MessageBubble'
import { InChatPayModal } from './InChatPayModal'
import { InChatRequestModal, InChatSplitModal } from './InChatRequestModal'
import type { Conversation, Message } from '../../types/index'

/** The chat screen: header, messages with date chips, quick actions and the input bar. */
export function ChatPanel({ conv, myAddress, messages, onBack }: {
  conv: Conversation
  myAddress: string
  messages: Message[]
  onBack: () => void
}) {
  const other = conv.participants.find((p) => !isSameAddress(p, myAddress)) ?? conv.participants[0]
  const otherProfile = useProfile(other)
  const [input, setInput] = useState('')
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [modal, setModal] = useState<'send' | 'request' | 'split' | null>(null)
  const [plusOpen, setPlusOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)

  // A badge only for wallets that have set up a SocialPay profile (a real name, not just their address).
  const username = otherProfile?.username?.trim() ?? ''
  const hasProfile = username !== '' && !username.startsWith('0x') && !username.includes('...')
  const title = hasProfile ? username : formatAddress(other)

  useEffect(() => {
    // Only auto-scroll when already near the bottom, so reading history is not yanked away.
    const el = scrollRef.current
    if (!el) { bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' }); return }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    if (distanceFromBottom > 160) return
    requestAnimationFrame(() => { bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' }) })
  }, [messages.length])

  // The field grows with what is typed, up to a few lines.
  useEffect(() => {
    const el = fieldRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`
  }, [input])

  async function sendMessage() {
    const text = input.trim()
    if (!text || sending) return
    setSending(true)
    try {
      // No wallet prompt: signing in once already proves the wallet, and the server saves the message under it.
      appStore.sendMessage(conv.id, myAddress, text, replyTo?.id)
      setInput('')
      setReplyTo(null)
    } catch {
      toast.error('Could not send the message. Please try again.')
    } finally {
      setSending(false)
    }
  }

  const visibleMessages = useMemo(() => messages.filter((m) => !m.deletedForMe), [messages])
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])
  const rows = useMemo(() => withDayChips(visibleMessages), [visibleMessages])

  const quick = [
    { id: 'send' as const, label: 'Send', icon: ArrowUpRight },
    { id: 'request' as const, label: 'Request', icon: ArrowDownLeft },
    { id: 'split' as const, label: 'Split', icon: Users },
  ]

  return (
    <div className="chat-ui flex h-full min-w-0 flex-col" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      {/* Header */}
      <div className="flex flex-shrink-0 items-center gap-2.5 border-b px-2 py-2.5 sm:gap-3 sm:px-4" style={{ borderColor: 'var(--c-border)', borderBottomWidth: 0.5, background: 'var(--c-surface)' }}>
        <button type="button" onClick={onBack} aria-label="Back to chats" className="c-sub flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full active:scale-95 md:hidden">
          <ArrowLeft size={22} />
        </button>
        <span className="c-ring flex-shrink-0 rounded-full"><Avatar address={other} size={40} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[16px] font-semibold leading-tight">{title}</span>
            {hasProfile && <BadgeCheck size={17} aria-label="Has a SocialPay profile" className="flex-shrink-0" style={{ color: 'var(--c-ok)' }} />}
          </div>
          <div className="c-sub mt-0.5 flex items-center gap-1.5 text-[12.5px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/chains/arc.svg" alt="" width={13} height={13} className="rounded-full" />
            <span>Arc network</span>
            {hasProfile && <span className="mono hidden truncate sm:inline">· {formatAddress(other)}</span>}
          </div>
        </div>
        <button type="button" onClick={() => setModal('send')} className="c-chip flex h-10 flex-shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold active:scale-95">
          <DollarSign size={15} aria-hidden /> Pay
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-4 py-4">
        {visibleMessages.length === 0 && (
          <div className="flex items-center justify-center py-12"><p className="c-sub text-sm">Start the conversation</p></div>
        )}
        {rows.map((row) =>
          row.type === 'day' ? (
            <div key={row.key} className="flex justify-center py-2"><span className="c-day rounded-full px-3 py-1 text-[12px] font-medium">{row.label}</span></div>
          ) : (
            <MessageBubble
              key={row.key}
              msg={row.msg}
              isMine={isSameAddress(row.msg.senderAddress, myAddress)}
              wallet={myAddress}
              replyMsg={row.msg.replyToId ? byId.get(row.msg.replyToId) ?? null : null}
              onReply={() => setReplyTo(row.msg)}
              onDelete={() => appStore.deleteMessageForMe(conv.id, row.msg.id)}
            />
          ),
        )}
        <div ref={bottomRef} />
      </div>

      {/* Reply banner */}
      {replyTo && (
        <div className="flex flex-shrink-0 items-center gap-3 border-t px-4 py-2" style={{ borderColor: 'var(--c-border)', borderTopWidth: 0.5, background: 'var(--c-chip)' }}>
          <Reply size={14} style={{ color: 'var(--c-accent)' }} aria-hidden />
          <p className="c-sub flex-1 truncate text-xs">Replying to: {replyTo.content.slice(0, 60)}</p>
          <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="c-sub flex h-8 w-8 items-center justify-center"><X size={15} /></button>
        </div>
      )}

      {/* Quick actions and input */}
      <div className="flex-shrink-0 border-t" style={{ borderColor: 'var(--c-border)', borderTopWidth: 0.5, background: 'var(--c-surface)' }}>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-1 pt-2.5">
          {quick.map((q) => (
            <button key={q.id} type="button" onClick={() => setModal(q.id)} className="c-chip flex h-9 flex-shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium active:scale-95">
              <q.icon size={15} aria-hidden /> {q.label}
            </button>
          ))}
        </div>
        <div className="relative flex items-end gap-2 px-3 pb-2.5 pt-1.5">
          <button type="button" onClick={() => setPlusOpen((v) => !v)} aria-label="More actions" aria-expanded={plusOpen}
            className="c-sub flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full active:scale-95">
            <Plus size={24} />
          </button>
          {plusOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setPlusOpen(false)} aria-hidden />
              <div role="menu" className="c-menu absolute bottom-full left-3 z-40 mb-2 w-48 rounded-2xl p-1.5">
                {quick.map((q) => (
                  <button key={q.id} type="button" role="menuitem" onClick={() => { setPlusOpen(false); setModal(q.id) }}
                    className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium hover:bg-[var(--c-chip)]">
                    <q.icon size={17} aria-hidden style={{ color: 'var(--c-link)' }} /> {q.label}
                  </button>
                ))}
              </div>
            </>
          )}
          <textarea
            ref={fieldRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage() } }}
            placeholder="Message or send USDC…"
            rows={1}
            enterKeyHint="send"
            aria-label="Message"
            className="c-field min-h-[44px] w-full min-w-0 flex-1 resize-none rounded-[22px] px-4 py-[11px] text-[15px] leading-[22px] outline-none"
          />
          <button type="button" onClick={() => void sendMessage()} disabled={!input.trim() || sending} aria-label="Send message"
            className="c-btn flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full transition-transform active:scale-95">
            <Send size={19} />
          </button>
        </div>
      </div>

      <InChatPayModal open={modal === 'send'} onClose={() => setModal(null)} convId={conv.id} myAddress={myAddress} recipient={other} />
      <InChatRequestModal open={modal === 'request'} onClose={() => setModal(null)} convId={conv.id} myAddress={myAddress} />
      <InChatSplitModal open={modal === 'split'} onClose={() => setModal(null)} convId={conv.id} myAddress={myAddress} defaultPeople={conv.participants.length} />
    </div>
  )
}
