'use client'
import type { Message } from '../../types/index'
import { reactTo } from '../../lib/chatReactions'

/** Small chips under a message: each reaction with how many chose it. Tap to add or remove yours. */
export function ReactionChips({ msg, wallet }: { msg: Message; wallet: string }) {
  const entries = Object.entries(msg.reactions ?? {}).filter(([, list]) => list.length > 0)
  if (entries.length === 0) return null
  const me = wallet.toLowerCase()
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {entries.map(([emoji, list]) => {
        const mine = list.some((a) => a.toLowerCase() === me)
        return (
          <button
            key={emoji}
            type="button"
            data-mine={mine}
            aria-pressed={mine}
            aria-label={`${emoji} ${list.length}${mine ? ', yours' : ''}`}
            onClick={(e) => { e.stopPropagation(); void reactTo({ conversationId: msg.conversationId, message: msg, wallet, emoji }) }}
            className="c-react inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] font-medium transition-transform active:scale-95"
          >
            <span aria-hidden>{emoji}</span>
            <span className="tabnum">{list.length}</span>
          </button>
        )
      })}
    </div>
  )
}
