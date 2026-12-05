'use client'
import { Reply, Trash2 } from 'lucide-react'
import { ALLOWED_REACTIONS } from '../../../lib/reactions'
import { myReaction, reactTo } from '../../lib/chatReactions'
import type { Message } from '../../types/index'

/** The menu a long-press opens: pick a reaction, or reply to or delete the message for yourself. */
export function ReactionBar({ msg, wallet, isMine, onClose, onReply, onDelete }: {
  msg: Message
  wallet: string
  isMine: boolean
  onClose: () => void
  onReply: () => void
  onDelete: () => void
}) {
  const current = myReaction(msg, wallet)
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); onClose() }} aria-hidden />
      <div role="menu" aria-label="Message options" className={`absolute bottom-full z-50 mb-2 flex w-max max-w-[88vw] flex-col gap-1 ${isMine ? 'right-0 items-end' : 'left-0 items-start'}`}>
        <div className="c-menu flex items-center gap-0.5 rounded-full p-1">
          {ALLOWED_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              role="menuitemradio"
              aria-checked={current === emoji}
              aria-label={`React ${emoji}`}
              onClick={(e) => { e.stopPropagation(); onClose(); void reactTo({ conversationId: msg.conversationId, message: msg, wallet, emoji }) }}
              className="flex h-11 w-11 items-center justify-center rounded-full text-[22px] transition-transform active:scale-90"
              style={current === emoji ? { background: 'var(--c-chip)' } : undefined}
            >
              <span aria-hidden>{emoji}</span>
            </button>
          ))}
        </div>
        <div className="c-menu flex items-center gap-1 rounded-full p-1">
          <button type="button" role="menuitem" onClick={(e) => { e.stopPropagation(); onClose(); onReply() }}
            className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold active:scale-95">
            <Reply size={15} aria-hidden /> Reply
          </button>
          <button type="button" role="menuitem" onClick={(e) => { e.stopPropagation(); onClose(); onDelete() }}
            className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold active:scale-95" style={{ color: 'var(--c-bad)' }}>
            <Trash2 size={15} aria-hidden /> Delete for me
          </button>
        </div>
      </div>
    </>
  )
}
