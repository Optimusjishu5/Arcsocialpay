import { useState, useRef, useEffect } from 'react'
import { toast } from 'sonner'
import {
  Search, Plus, Send, ArrowLeft, Reply, Trash2, DollarSign, X,
  CheckCheck, Clock, AlertCircle, MessageSquare, Loader2, BellRing
} from 'lucide-react'
import { isAddress } from 'viem'
import { useWaitForTransactionReceipt } from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import { useArcAccount, useUsdcBalance, useSendUsdc, ARC_CHAIN_ID, USDC_ADDRESS } from '../hooks/useArcWallet'
import { useSocialPay } from '../hooks/useSocialPay'
import { GradientIcon, toneStyle, toneVars } from './dashboard/ui'
import { appStore, useStoreSelector } from '../store/appStore'
import { retrySignIn, useChatAuthError, useChatAuthState } from '../lib/chatSession'
import { deviceAlertsState, enableDeviceAlerts, setViewingConversation, type DeviceAlerts } from '../lib/incomingAlerts'
import { Avatar } from './ui/Avatar'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'
import { TxSpinner } from './ui/TxStatusBadge'
import { formatAddress, formatChatTime, parseOnchainError, ZERO_ADDRESS, AMOUNT_REGEX, isSameAddress } from '../utils/format'
import type { Message, Conversation, PaymentMessage } from '../types/index'
import { ExplorerLinks } from './ui/ExplorerLinks'

function getBlockedRecipientReason(recipient: string, myAddress: string): string | null {
  const lower = recipient.toLowerCase()
  if (lower === ZERO_ADDRESS.toLowerCase()) return 'Cannot send to the zero address (0x000...000)'
  if (lower === USDC_ADDRESS.toLowerCase()) return 'Cannot send to the USDC contract address'
  if (lower === myAddress.toLowerCase()) return 'Cannot send to yourself'
  return null
}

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
              : conv.lastMessage.content}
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

// ── Chat Panel ─────────────────────────────────────────────────────────────

function ChatPanel({ conv, myAddress, messages, onBack }: {
  conv: Conversation
  myAddress: string
  messages: Message[]
  onBack: () => void
}) {
  const other = conv.participants.find((p) => !isSameAddress(p, myAddress)) ?? conv.participants[0]
  const [input, setInput] = useState('')
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [showPayModal, setShowPayModal] = useState(false)
  const [sending, setSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Only auto-scroll when the user is already near the bottom, so reading
    // history isn't yanked away. Use instant scrolling + rAF to avoid smooth-
    // scroll jank on large histories.
    const el = scrollRef.current
    if (!el) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' })
      return
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    if (distanceFromBottom > 160) return
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' })
    })
  }, [messages.length])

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

  function deleteMsg(id: string) {
    appStore.deleteMessageForMe(conv.id, id)
  }

  const visibleMessages = messages.filter((m) => !m.deletedForMe)

  return (
    <div className="flex h-full min-w-0 flex-col" style={{ background: 'var(--bg)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      {/* Header */}
      <div className="flex items-center gap-2 px-2 py-2 sm:gap-3 sm:px-4 sm:py-3 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface-strong)' }}>
        <button onClick={onBack} aria-label="Back to chats" className="md:hidden flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full transition-colors active:scale-95 hover:bg-[var(--surface-muted)]"
          style={{ color: 'var(--ink)' }}>
          <ArrowLeft size={20} />
        </button>
        <Avatar address={other} size={36} />
        <div className="flex-1 min-w-0">
          <div className="truncate font-semibold text-sm" style={{ color: 'var(--ink)' }}>
            {appStore.getProfile(other)?.username || formatAddress(other)}
          </div>
          <div className="mono hidden truncate text-xs sm:block" style={{ color: 'var(--subtle)' }}>{other}</div>
          <div className="mono truncate text-[11px] sm:hidden" style={{ color: 'var(--subtle)' }}>{formatAddress(other)}</div>
        </div>
        <button
          onClick={() => setShowPayModal(true)}
          className="flex h-11 flex-shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-all active:scale-95 hover:-translate-y-0.5"
          style={toneStyle('green')}>
          <DollarSign size={14} />
          Pay
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4 space-y-2 sm:px-4">
        {visibleMessages.length === 0 && (
          <div className="flex items-center justify-center py-12">
            <p className="text-sm" style={{ color: 'var(--muted)' }}>Start the conversation</p>
          </div>
        )}
        {visibleMessages.map((msg) => (
          <MessageBubble
            key={msg.id}
            msg={msg}
            isMine={isSameAddress(msg.senderAddress, myAddress)}
            allMessages={messages}
            onReply={() => setReplyTo(msg)}
            onDelete={() => deleteMsg(msg.id)}
          />
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Reply banner */}
      {replyTo && (
        <div className="flex items-center gap-3 px-4 py-2 border-t"
          style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
          <Reply size={14} style={{ color: 'var(--accent)' }} />
          <p className="text-xs flex-1 truncate" style={{ color: 'var(--muted)' }}>
            Replying to: {replyTo.content.slice(0, 60)}
          </p>
          <button onClick={() => setReplyTo(null)} style={{ color: 'var(--muted)' }}><X size={14} /></button>
        </div>
      )}

      {/* Input */}
      <div className="flex items-end gap-2 px-3 py-2.5 sm:px-4 sm:py-3 flex-shrink-0"
        style={{ borderTop: '1px solid var(--border)', background: 'var(--surface-strong)' }}>
        <div className="flex-1 rounded-2xl px-4 py-2 min-h-[44px] max-h-28 overflow-hidden"
          data-tp="">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage() }
            }}
            placeholder="Message..."
            rows={1}
            enterKeyHint="send"
            aria-label="Message"
            className="w-full text-sm bg-transparent outline-none resize-none"
            style={{ color: 'var(--ink)' }}
          />
        </div>
        <button
          onClick={() => void sendMessage()}
          disabled={!input.trim() || sending}
          className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 transition-all disabled:opacity-40 active:scale-95"
          style={toneStyle('violet')}>
          <Send size={18} />
        </button>
      </div>

      {/* In-chat pay modal */}
      <InChatPayModal
        open={showPayModal}
        onClose={() => setShowPayModal(false)}
        convId={conv.id}
        myAddress={myAddress}
        recipient={other}
      />
    </div>
  )
}

// ── Message Bubble ─────────────────────────────────────────────────────────

function MsgStatus({ status, isMine }: { status: Message['status']; isMine: boolean }) {
  if (status === 'sending') return <Clock size={10} style={{ color: 'rgba(255,255,255,0.5)' }} />
  if (status === 'failed') return <AlertCircle size={10} style={{ color: 'var(--danger)' }} />
  return <CheckCheck size={10} style={{ color: isMine ? 'rgba(255,255,255,0.7)' : 'var(--muted)' }} />
}

function MessageBubble({ msg, isMine, allMessages, onReply, onDelete }: {
  msg: Message
  isMine: boolean
  allMessages: Message[]
  onReply: () => void
  onDelete: () => void
}) {
  const replyMsg = msg.replyToId ? allMessages.find((m) => m.id === msg.replyToId) : null
  // Phones have no hover, so tapping a message shows Reply and Delete under it.
  const [tapped, setTapped] = useState(false)

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} group`}>
      <div className={`max-w-[85%] sm:max-w-[75%] ${isMine ? 'items-end' : 'items-start'} flex flex-col gap-0.5`}>
        {replyMsg && (
          <div className="px-3 py-1.5 rounded-xl text-xs border-l-2 mb-0.5"
            style={{
              background: 'var(--surface-muted)',
              borderColor: 'var(--accent)',
              color: 'var(--muted)',
              maxWidth: '100%',
            }}>
            <div className="truncate">{replyMsg.content.slice(0, 60)}</div>
          </div>
        )}

        <div className="relative" onClick={() => setTapped((v) => !v)}>
          {/* Payment card */}
          {msg.paymentTx ? (
            <PaymentBubble paymentTx={msg.paymentTx} isMine={isMine} />
          ) : (
            <div
              className="px-3 py-2 rounded-2xl relative"
              style={{
                background: isMine ? 'linear-gradient(135deg, var(--tone-from), var(--tone-to))' : 'var(--surface-strong)',
                border: isMine ? 'none' : '1px solid var(--border)',
              }}
            >
              <p className="text-sm leading-relaxed"
                style={{ color: isMine ? '#fff' : 'var(--ink)' }}>
                {msg.content}
              </p>
              <div className={`flex items-center gap-1 mt-0.5 ${isMine ? 'justify-end' : 'justify-start'}`}>
                <span className="text-xs" style={{ color: isMine ? 'rgba(255,255,255,0.55)' : 'var(--subtle)' }}>
                  {formatChatTime(msg.createdAt)}
                </span>
                {isMine && <MsgStatus status={msg.status} isMine={isMine} />}
              </div>
            </div>
          )}

          {/* Actions (hover on desktop) */}
          <div className={`absolute top-1/2 -translate-y-1/2 ${isMine ? 'right-full mr-1' : 'left-full ml-1'} opacity-0 group-hover:opacity-100 transition-opacity hidden md:flex items-center gap-0.5`}>
            <button onClick={onReply}
              className="w-7 h-7 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--surface-muted)]"
              style={{ color: 'var(--muted)' }}>
              <Reply size={13} />
            </button>
            <button onClick={onDelete}
              className="w-7 h-7 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--danger-bg)]"
              style={{ color: 'var(--muted)' }}>
              <Trash2 size={13} />
            </button>
          </div>
        </div>
        {tapped && (
          <div className="flex items-center gap-2 md:hidden">
            <button onClick={() => { setTapped(false); onReply() }} className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold active:scale-95"
              style={{ background: 'var(--surface-muted)', color: 'var(--ink)', border: '1px solid var(--border)' }}>
              <Reply size={14} /> Reply
            </button>
            <button onClick={() => { setTapped(false); onDelete() }} className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold active:scale-95"
              style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
              <Trash2 size={14} /> Delete for me
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function PaymentBubble({ paymentTx, isMine }: { paymentTx: PaymentMessage; isMine: boolean }) {
  const statusColor = paymentTx.status === 'confirmed' ? 'var(--success)' : paymentTx.status === 'failed' ? 'var(--danger)' : '#a16207'

  return (
    <div className="rounded-2xl overflow-hidden min-w-[200px]"
      style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)' }}>
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <div className="w-8 h-8 rounded-full flex items-center justify-center"
          style={{ background: isMine ? 'var(--danger-bg)' : 'var(--success-bg)' }}>
          <DollarSign size={16} style={{ color: isMine ? 'var(--danger)' : 'var(--success)' }} />
        </div>
        <div>
          <div className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
            {isMine ? 'You sent' : 'Received'}
          </div>
          <div className="tabnum font-bold text-sm" style={{ color: 'var(--ink)' }}>
            {paymentTx.amount} USDC
          </div>
        </div>
      </div>
      <div className="px-3 pb-3 flex items-center justify-between">
        <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ color: statusColor, background: `${statusColor}18` }}>
          {paymentTx.status}
        </span>
        <ExplorerLinks hash={paymentTx.txHash} chainId={paymentTx.chainId || ARC_CHAIN_ID} variant="text" className="justify-end" />
      </div>
    </div>
  )
}

// ── In-Chat Pay Modal ──────────────────────────────────────────────────────

function InChatPayModal({ open, onClose, convId, myAddress, recipient }: {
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
