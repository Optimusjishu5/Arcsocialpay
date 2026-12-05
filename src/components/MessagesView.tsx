import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { Search, Plus, Send, X, MessageSquare, Loader2, BellRing } from 'lucide-react'
import { isAddress } from 'viem'
import { ConnectKitButton } from 'connectkit'
import { useArcAccount, USDC_ADDRESS } from '../hooks/useArcWallet'
import { GradientIcon, toneStyle, toneVars } from './dashboard/ui'
import { appStore, useStoreSelector } from '../store/appStore'
import { retrySignIn, useChatAuthError, useChatAuthState } from '../lib/chatSession'
import { deviceAlertsState, enableDeviceAlerts, setViewingConversation, type DeviceAlerts } from '../lib/incomingAlerts'
import { Avatar } from './ui/Avatar'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'
import { formatAddress, formatChatTime, ZERO_ADDRESS, isSameAddress } from '../utils/format'
import type { Conversation } from '../types/index'
import { ChatPanel } from './chat/ChatPanel'
import { parseRequestMessage } from '../lib/chatFormat'

interface Props {
  initialConvId?: string
}

/** Shown only when chats are kept on the server and this wallet has not signed in yet. */
function ChatSignInNotice() {
  const state = useChatAuthState()
  const detail = useChatAuthError()
  const [slow, setSlow] = useState(false)

  // If the wallet never shows the request, offer a way to ask again instead of waiting forever.
  useEffect(() => {
    if (state !== 'signing') return
    const t = setTimeout(() => setSlow(true), 20_000)
    return () => { clearTimeout(t); setSlow(false) }
  }, [state])

  if (state !== 'idle' && state !== 'declined' && state !== 'unavailable' && state !== 'signing') return null
  const signing = state === 'signing'
  const text =
    signing ? (slow ? 'No request showing? Open your wallet app and look for the signature request, or ask again.' : 'Confirm the free signature in your wallet to load your chats.')
    : state === 'unavailable' ? 'Chat sync is unavailable right now. Your chats on this device are shown.'
    : state === 'declined' ? 'Signature not completed. Sign in to load your saved chats. It is free and sends no money.'
    : 'Sign in with your wallet to load your saved chats. It is a free signature.'
  const action = signing ? (slow ? 'Ask again' : null) : state === 'unavailable' ? 'Retry' : 'Sign in'
  return (
    <div className="mx-3 mb-2 flex items-center gap-3 rounded-2xl px-3 py-3 text-xs" style={{ background: 'var(--surface-muted)', color: 'var(--ink-2)', border: '1px solid var(--border)' }} role="status" aria-live="polite">
      {signing && !slow && <Loader2 size={16} className="flex-shrink-0 animate-spin" style={{ color: 'var(--tone-text, var(--accent))' }} aria-hidden />}
      <span className="flex-1 leading-snug">
        {text}
        {state === 'declined' && detail && <span className="mt-1 block" style={{ color: 'var(--subtle)' }}>{detail}</span>}
      </span>
      {action && (
        <button onClick={retrySignIn} className="h-11 flex-shrink-0 rounded-full px-4 text-sm font-semibold active:scale-95 transition-transform"
          style={toneStyle('violet')}>
          {action}
        </button>
      )}
    </div>
  )
}

/** One tap to allow system alerts for new messages. Hidden once answered or when the browser has none. */
function MessageAlertsChip() {
  // The app is drawn in the browser only, so the permission can be read straight away.
  const [state, setState] = useState<DeviceAlerts>(() => deviceAlertsState())
  if (state !== 'default') return null
  return (
    <button
      type="button"
      onClick={() => { void enableDeviceAlerts().then((r) => { setState(r); if (r === 'granted') toast.success('Message alerts are on') }) }}
      className="mx-3 mb-2 flex h-11 items-center gap-2 rounded-2xl px-3 text-sm font-semibold active:scale-[0.98] transition-transform"
      style={{ background: 'var(--surface-muted)', border: '1px solid var(--border)', color: 'var(--ink)' }}
    >
      <BellRing size={16} aria-hidden style={{ color: 'var(--tone-text, var(--accent))' }} />
      Turn on alerts for new messages
    </button>
  )
}

export function MessagesView({ initialConvId }: Props) {
  const { address, isConnected } = useArcAccount()
  const conversations = useStoreSelector((s) => s.conversations)
  const messages = useStoreSelector((s) => s.messages)
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConvId ?? null)
  const [search, setSearch] = useState('')
  const [showNewChat, setShowNewChat] = useState(false)

  // Tell the alert system which chat is open, so messages in it do not ring.
  useEffect(() => {
    setViewingConversation(activeConvId)
    return () => setViewingConversation(null)
  }, [activeConvId])

  // While a chat is open on a phone, the bottom tabs step aside so the message box is never covered.
  useEffect(() => {
    const el = document.documentElement
    if (activeConvId) el.setAttribute('data-chat-open', '1')
    else el.removeAttribute('data-chat-open')
    return () => el.removeAttribute('data-chat-open')
  }, [activeConvId])

  if (!isConnected) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100dvh-120px)] gap-4 px-6">
        <p className="text-base font-medium text-center" style={{ color: 'var(--muted)' }}>
          Connect your wallet to start messaging
        </p>
        <ConnectKitButton />
      </div>
    )
  }

  const myConvs = conversations
    .filter((c) => c.participants.some((p) => isSameAddress(p, address!)))
    .filter((c) => {
      if (!search) return true
      const other = c.participants.find((p) => !isSameAddress(p, address)) ?? ''
      return other.toLowerCase().includes(search.toLowerCase())
    })

  const activeConv = activeConvId ? conversations.find((c) => c.id === activeConvId) ?? null : null

  // Mobile: show either list or chat
  const showList = !activeConvId
  const showChat = !!activeConvId

  return (
    <div className={`tone-scope flex overflow-hidden md:h-[calc(100dvh-60px)] ${showChat ? 'h-[calc(100dvh-var(--topbar-h))]' : 'h-[calc(100dvh-var(--topbar-h)-var(--bottomnav-h))]'}`} style={toneVars('violet')}>
      {/* Conversation List */}
      <div className={`flex flex-col border-r ${showChat ? 'hidden md:flex' : 'flex'} w-full md:w-80 flex-shrink-0`}
        style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="flex items-center gap-2.5">
            <GradientIcon icon={MessageSquare} tone="violet" size={32} />
            <h2 className="display font-semibold text-base" style={{ color: 'var(--ink)' }}>Messages</h2>
          </div>
          <button onClick={() => setShowNewChat(true)} aria-label="New chat"
            className="w-11 h-11 rounded-full flex items-center justify-center transition-transform active:scale-95 hover:-translate-y-0.5"
            style={toneStyle('pink')}>
            <Plus size={18} />
          </button>
        </div>
        {/* Search */}
        <div className="px-3 py-2">
          <div className="flex items-center gap-2 h-11 px-3 rounded-xl"
            data-tp="">
            <Search size={14} style={{ color: 'var(--subtle)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations"
              className="flex-1 text-sm bg-transparent outline-none"
              style={{ color: 'var(--ink)' }}
            />
            {search && (
              <button onClick={() => setSearch('')} style={{ color: 'var(--subtle)' }}>
                <X size={12} />
              </button>
            )}
          </div>
        </div>
        <ChatSignInNotice />
        <MessageAlertsChip />
        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {myConvs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <GradientIcon icon={Send} tone="violet" size={52} />
              <p className="text-sm font-medium" style={{ color: 'var(--muted)' }}>No conversations yet</p>
              <Button size="sm" onClick={() => setShowNewChat(true)}>Start a chat</Button>
            </div>
          ) : (
            myConvs.map((conv) => (
              <ConvItem
                key={conv.id}
                conv={conv}
                myAddress={address!}
                isActive={conv.id === activeConvId}
                onClick={() => { setActiveConvId(conv.id); appStore.markConversationRead(conv.id) }}
              />
            ))
          )}
        </div>
      </div>

      {/* Chat Panel */}
      <div className={`flex-1 min-w-0 flex-col ${showList ? 'hidden md:flex' : 'flex'}`}>
        {activeConv ? (
          <ChatPanel
            conv={activeConv}
            myAddress={address!}
            messages={messages[activeConv.id] ?? []}
            onBack={() => setActiveConvId(null)}
          />
        ) : (
          <div className="flex-1 hidden md:flex flex-col items-center justify-center gap-3"
            style={{ background: 'var(--bg)' }}>
            <GradientIcon icon={MessageSquare} tone="violet" size={68} />
            <p className="font-medium" style={{ color: 'var(--muted)' }}>Select a conversation</p>
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      <NewChatModal
        open={showNewChat}
        onClose={() => setShowNewChat(false)}
        myAddress={address!}
        onCreated={(convId) => { setShowNewChat(false); setActiveConvId(convId) }}
      />
    </div>
  )
}

// ── Conversation Item ──────────────────────────────────────────────────────

function ConvItem({ conv, myAddress, isActive, onClick }: {
  conv: Conversation
  myAddress: string
  isActive: boolean
  onClick: () => void
}) {
  const other = conv.participants.find((p) => !isSameAddress(p, myAddress)) ?? conv.participants[0]
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3 w-full px-4 py-3.5 min-h-[68px] transition-colors text-left active:bg-[var(--surface-muted)]"
      style={{ background: isActive ? 'var(--surface-muted)' : 'transparent', contentVisibility: 'auto', containIntrinsicSize: 'auto 68px' }}
    >
      <Avatar address={other} size={44} showRing={isActive} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <span className="font-semibold text-sm truncate" style={{ color: 'var(--ink)' }}>
            {appStore.getProfile(other)?.username || formatAddress(other)}
          </span>
          {conv.lastMessage && (
            <span className="text-xs flex-shrink-0" style={{ color: 'var(--subtle)' }}>
              {formatChatTime(conv.lastMessage.createdAt)}
            </span>
          )}
        </div>
        {!conv.lastMessage && <p className="text-xs" style={{ color: 'var(--subtle)' }}>No messages yet</p>}
        {conv.lastMessage && (
          <p className="text-sm truncate" style={{ color: 'var(--muted)' }}>
            {isSameAddress(conv.lastMessage.senderAddress, myAddress) ? 'You: ' : ''}
            {conv.lastMessage.paymentTx
              ? `Sent ${conv.lastMessage.paymentTx.amount} USDC`
              : parseRequestMessage(conv.lastMessage.content)?.label || conv.lastMessage.content}
          </p>
        )}
      </div>
      {conv.unreadCount > 0 && (
        <span className="min-w-[22px] h-[22px] px-1 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0"
          style={toneStyle('pink')}>
          {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
        </span>
      )}
    </button>
  )
}

// ── New Chat Modal ─────────────────────────────────────────────────────────

function NewChatModal({ open, onClose, myAddress, onCreated }: {
  open: boolean
  onClose: () => void
  myAddress: string
  onCreated: (convId: string) => void
}) {
  const [addr, setAddr] = useState('')
  const [err, setErr] = useState('')

  function start() {
    setErr('')
    if (!isAddress(addr)) { setErr('Enter a valid wallet address'); return }
    if (addr.toLowerCase() === myAddress.toLowerCase()) { setErr('Cannot chat with yourself'); return }
    if (addr.toLowerCase() === ZERO_ADDRESS.toLowerCase()) { setErr('Cannot chat with the zero address'); return }
    if (addr.toLowerCase() === USDC_ADDRESS.toLowerCase()) { setErr('Cannot chat with the USDC contract address'); return }
    appStore.ensureProfile(addr)
    const conv = appStore.getOrCreateConversation(myAddress, addr)
    onCreated(conv.id)
    setAddr('')
  }

  return (
    <Modal open={open} onClose={() => { onClose(); setAddr(''); setErr('') }} title="New Message">
      <div className="space-y-3">
        <input
          type="text"
          value={addr}
          onChange={(e) => setAddr(e.target.value.trim())}
          placeholder="Wallet address (0x...)"
          className="w-full h-11 rounded-xl px-3 text-sm mono outline-none focus:ring-2 focus:ring-[var(--focus)]"
          data-ti=""
        />
        {err && <p className="text-sm" style={{ color: 'var(--danger)' }}>{err}</p>}
        <Button className="w-full" onClick={start}>Start Chat</Button>
      </div>
    </Modal>
  )
}
