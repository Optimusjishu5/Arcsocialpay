'use client'
import { memo, useRef, useState } from 'react'
import { AlertCircle, CheckCheck, Clock, Reply, Smile, Trash2 } from 'lucide-react'
import { messageTime, parseRequestMessage } from '../../lib/chatFormat'
import { PaymentCard } from './PaymentCard'
import { RequestCard } from './RequestCard'
import { ReactionBar } from './ReactionBar'
import { ReactionChips } from './ReactionChips'
import type { Message } from '../../types/index'

function MsgStatus({ status }: { status: Message['status'] }) {
  if (status === 'sending') return <Clock size={12} aria-label="Sending" />
  if (status === 'failed') return <AlertCircle size={12} aria-label="Failed" style={{ color: '#FFD0CB' }} />
  return <CheckCheck size={14} aria-label="Sent" />
}

/** Long-press on touch, right-click or the smile button with a mouse. */
function useLongPress(onLong: () => void, ms = 420) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fired = useRef(false)
  const cancel = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null } }
  return {
    /** True once if the last press was a long-press, so the click that follows it can be ignored. */
    consumeLong: () => { const was = fired.current; fired.current = false; return was },
    handlers: {
      onPointerDown: () => { fired.current = false; cancel(); timer.current = setTimeout(() => { fired.current = true; onLong() }, ms) },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onPointerMove: cancel,
      onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); cancel(); fired.current = true; onLong() },
    },
  }
}

export const MessageBubble = memo(function MessageBubble({ msg, isMine, wallet, replyMsg, onReply, onDelete }: {
  msg: Message
  isMine: boolean
  wallet: string
  replyMsg: Message | null
  onReply: () => void
  onDelete: () => void
}) {
  // Phones have no hover: a tap shows Reply and Delete; a long-press opens the reaction menu.
  const [tapped, setTapped] = useState(false)
  const [menu, setMenu] = useState(false)
  const press = useLongPress(() => { setTapped(false); setMenu(true) })
  const request = msg.paymentTx ? null : parseRequestMessage(msg.content)

  return (
    <div className={`group flex ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div className={`flex max-w-[86%] flex-col sm:max-w-[75%] ${isMine ? 'items-end' : 'items-start'}`}>
        {replyMsg && (
          <div className="mb-1 max-w-full rounded-xl border-l-2 px-3 py-1.5 text-xs" style={{ background: 'var(--c-chip)', borderColor: 'var(--c-accent)', color: 'var(--c-sub)' }}>
            <div className="truncate">{replyMsg.content.slice(0, 60)}</div>
          </div>
        )}

        <div className="relative max-w-full" {...press.handlers} onClick={() => { if (press.consumeLong()) return; setTapped((v) => !v) }}>
          {msg.paymentTx ? (
            <PaymentCard paymentTx={msg.paymentTx} isMine={isMine} createdAt={msg.createdAt} />
          ) : request ? (
            <RequestCard req={request} isMine={isMine} createdAt={msg.createdAt} />
          ) : (
            <div className={`${isMine ? 'c-bubble-out' : 'c-bubble-in'} px-3.5 pb-1.5 pt-2.5`}>
              <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.4]">{msg.content}</p>
              <div className={`mt-0.5 flex items-center gap-1 text-[11px] ${isMine ? 'justify-end' : 'justify-start'}`}
                style={{ color: isMine ? 'rgba(255,255,255,0.75)' : 'var(--c-sub)' }}>
                <span className="tabnum">{messageTime(msg.createdAt)}</span>
                {isMine && <MsgStatus status={msg.status} />}
              </div>
            </div>
          )}

          {menu && <ReactionBar msg={msg} wallet={wallet} isMine={isMine} onClose={() => setMenu(false)} onReply={onReply} onDelete={onDelete} />}

          {/* Hover buttons on desktop */}
          <div className={`absolute top-1/2 hidden -translate-y-1/2 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 md:flex ${isMine ? 'right-full mr-1' : 'left-full ml-1'}`}>
            <button type="button" aria-label="React" onClick={(e) => { e.stopPropagation(); setMenu(true) }}
              className="c-sub flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--c-chip)]"><Smile size={15} /></button>
            <button type="button" aria-label="Reply" onClick={(e) => { e.stopPropagation(); onReply() }}
              className="c-sub flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--c-chip)]"><Reply size={15} /></button>
            <button type="button" aria-label="Delete for me" onClick={(e) => { e.stopPropagation(); onDelete() }}
              className="c-sub flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--c-chip)]"><Trash2 size={15} /></button>
          </div>
        </div>

        <ReactionChips msg={msg} wallet={wallet} />

        {tapped && (
          <div className="mt-1.5 flex items-center gap-2 md:hidden">
            <button type="button" onClick={() => { setTapped(false); onReply() }} className="c-chip flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold active:scale-95">
              <Reply size={14} aria-hidden /> Reply
            </button>
            <button type="button" onClick={() => { setTapped(false); onDelete() }} className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold active:scale-95" style={{ background: 'var(--c-bad-bg)', color: 'var(--c-bad)' }}>
              <Trash2 size={14} aria-hidden /> Delete for me
            </button>
          </div>
        )}
      </div>
    </div>
  )
})
