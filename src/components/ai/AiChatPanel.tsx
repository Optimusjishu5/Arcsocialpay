'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAccount } from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import { Send, Trash2, Loader2, KeyRound, Sparkles } from 'lucide-react'
import { useAiSession } from '../../hooks/useAiSession'
import { useProposalExecutor, type Settled } from '../../hooks/useProposalExecutor'
import { AiError, aiAvailable, askAi } from '../../lib/ai/client'
import { clearHistory, loadHistory, saveHistory, type ProposalEntry, type StoredMessage } from '../../lib/ai/chatStore'
import { revalidateProposal } from '../../lib/ai/proposals'
import { looksLikeSecret } from '../../lib/ai/validate'
import { generateId } from '../../utils/format'
import { ProposalCard } from './ProposalCard'

const SUGGESTIONS = ['What is my USDC balance?', 'I want to send USDC']

type Availability = 'checking' | 'on' | 'off'

/** Chat for the connected wallet. Each wallet gets its own panel (and its own browser-only history). */
export function AiChatPanel({ compact = false }: { compact?: boolean }) {
  const { address } = useAccount()
  if (!address) {
    return (
      <Gate title="Connect your wallet" text="SocialPay AI works with your own wallet. It never holds your keys.">
        <ConnectKitButton />
      </Gate>
    )
  }
  return <WalletChat key={address.toLowerCase()} address={address} compact={compact} />
}

function WalletChat({ address, compact }: { address: `0x${string}`; compact: boolean }) {
  const { session, state, error: authError, signIn, expire } = useAiSession(address)
  const [availability, setAvailability] = useState<Availability>('checking')
  const [messages, setMessages] = useState<StoredMessage[]>(() => loadHistory(address))
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    void aiAvailable().then((ok) => { if (alive) setAvailability(ok ? 'on' : 'off') })
    return () => { alive = false }
  }, [])

  // History belongs to one wallet and lives in this browser only.
  useEffect(() => { saveHistory(address, messages) }, [address, messages])

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [messages, sending])

  const patchEntry = useCallback((proposalId: string, patch: Partial<ProposalEntry>) => {
    setMessages((list) => list.map((m) => (m.proposals?.some((e) => e.proposal.id === proposalId)
      ? { ...m, proposals: m.proposals.map((e) => (e.proposal.id === proposalId ? { ...e, ...patch } : e)) }
      : m)))
  }, [])

  const onSettled = useCallback((s: Settled) => {
    patchEntry(s.id, { status: s.status, txHash: s.txHash, error: s.error })
  }, [patchEntry])

  const executor = useProposalExecutor(address, onSettled)

  async function send(text: string) {
    const content = text.trim()
    if (!content || sending || !session) return
    if (looksLikeSecret(content)) {
      setNotice('That looks like a private key. Never share it with anyone. Remove it and try again.')
      return
    }
    setNotice('')
    const userMsg: StoredMessage = { id: generateId(), role: 'user', content, createdAt: Date.now() }
    const history = [...messages, userMsg]
    setMessages(history)
    setInput('')
    setSending(true)
    try {
      const { reply, proposals } = await askAi(session, history.map((m) => ({ role: m.role, content: m.content })))
      const entries: ProposalEntry[] = []
      for (const p of proposals) {
        // The browser checks every proposal again and shows only the ones that still pass.
        const ok = revalidateProposal(p, address)
        if (ok.ok) entries.push({ proposal: ok.value, status: 'pending' })
      }
      setMessages((list) => [...list, {
        id: generateId(), role: 'assistant', createdAt: Date.now(),
        content: reply || (entries.length ? 'Review the payment below. Nothing is sent until you confirm in your wallet.' : 'I could not answer that. Try rephrasing.'),
        proposals: entries.length ? entries : undefined,
      }])
    } catch (e) {
      if (e instanceof AiError && e.code === 'unauthorized') expire()
      setNotice(e instanceof AiError ? (e.code === 'rate_limited' ? `Too many messages. Try again in ${e.retryAfter ?? 30}s.` : e.message) : 'Something went wrong. Try again.')
    } finally {
      setSending(false)
    }
  }

  function clearAll() {
    clearHistory(address)
    setMessages([])
    setNotice('')
  }

  // ── gates ──
  if (availability === 'off') {
    return <Gate title="SocialPay AI is not switched on yet" text="The server needs an OpenAI key and wallet sign-in set up before the assistant can answer." />
  }
  if (!session) {
    return (
      <Gate
        title="Sign in to use SocialPay AI"
        text="One free signature in your wallet proves it is yours. It costs no gas and gives the assistant no access to your funds."
      >
        <button
          type="button"
          onClick={() => void signIn()}
          disabled={state === 'signing'}
          className="min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          style={{ background: 'var(--accent)', color: 'var(--bg, #fff)' }}
        >
          {state === 'signing' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <KeyRound size={16} aria-hidden />}
          {state === 'signing' ? 'Waiting for your wallet' : 'Sign in with wallet'}
        </button>
        {authError && <p className="text-sm mt-3" role="alert" style={{ color: 'var(--danger)' }}>{authError}</p>}
        {state === 'unavailable' && <p className="text-sm mt-3" role="alert" style={{ color: 'var(--danger)' }}>Wallet sign-in is not available on this server.</p>}
      </Gate>
    )
  }

  const busy = executor.isBusy
  return (
    <div className={`flex flex-col min-h-0 ${compact ? 'h-full' : 'h-[calc(100dvh-var(--bottomnav-h)-120px)] md:h-[calc(100dvh-140px)]'}`}>
      <div className="flex-1 min-h-0 overflow-y-auto px-1 py-2 space-y-3" aria-live="polite">
        {messages.length === 0 && (
          <div className="text-center py-8 px-4">
            <span className="inline-flex w-12 h-12 rounded-2xl items-center justify-center" style={{ background: 'var(--surface-muted)', color: 'var(--accent)' }}>
              <Sparkles size={22} aria-hidden />
            </span>
            <p className="display text-lg font-bold mt-3 text-balance" style={{ color: 'var(--ink)' }}>Ask SocialPay AI</p>
            <p className="text-sm mt-1 text-pretty" style={{ color: 'var(--muted)' }}>Check your USDC balance or prepare a payment. You always review and sign it yourself.</p>
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => void send(s)} className="min-h-[44px] px-4 rounded-full text-sm font-medium"
                  style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)' }}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className="max-w-[88%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap break-words text-pretty"
              style={m.role === 'user'
                ? { background: 'var(--accent)', color: 'var(--bg, #fff)' }
                : { background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)' }}
            >
              {m.content}
            </div>
            {m.proposals?.map((e) => (
              <ProposalCard
                key={e.proposal.id}
                entry={e}
                live={executor.activeId === e.proposal.id ? { status: executor.status, explorerUrl: executor.explorerUrl } : undefined}
                refusal={executor.refusal?.id === e.proposal.id ? executor.refusal.reason : undefined}
                busyElsewhere={busy}
                onConfirm={() => executor.execute(e.proposal)}
                onCancel={() => patchEntry(e.proposal.id, { status: 'cancelled' })}
              />
            ))}
          </div>
        ))}
        {sending && (
          <p className="flex items-center gap-2 text-sm" role="status" style={{ color: 'var(--muted)' }}>
            <Loader2 size={15} className="animate-spin" aria-hidden /> Thinking
          </p>
        )}
        <div ref={endRef} />
      </div>

      {notice && <p className="text-sm px-2 pb-2" role="alert" style={{ color: 'var(--danger)' }}>{notice}</p>}

      <form
        className="flex items-end gap-2 pt-2"
        style={{ borderTop: '1px solid var(--border)' }}
        onSubmit={(ev) => { ev.preventDefault(); void send(input) }}
      >
        <label className="sr-only" htmlFor="ai-input">Message SocialPay AI</label>
        <textarea
          id="ai-input"
          value={input}
          onChange={(ev) => setInput(ev.target.value)}
          onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); void send(input) } }}
          rows={1}
          maxLength={2000}
          placeholder="Ask in any language"
          className="flex-1 min-h-[44px] max-h-32 resize-none rounded-xl px-3 py-2.5 text-sm outline-none"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)' }}
        />
        <button type="submit" disabled={sending || !input.trim()} aria-label="Send message"
          className="w-11 h-11 rounded-xl inline-flex items-center justify-center flex-shrink-0 disabled:opacity-50"
          style={{ background: 'var(--accent)', color: 'var(--bg, #fff)' }}>
          <Send size={18} aria-hidden />
        </button>
        <button type="button" onClick={clearAll} aria-label="Clear this conversation" title="Clear this conversation"
          className="w-11 h-11 rounded-xl inline-flex items-center justify-center flex-shrink-0"
          style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--muted)' }}>
          <Trash2 size={17} aria-hidden />
        </button>
      </form>
      <p className="text-xs mt-2 text-center text-pretty" style={{ color: 'var(--muted)' }}>
        SocialPay AI only prepares payments. History stays in this browser.
      </p>
    </div>
  )
}

function Gate({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="text-center py-10 px-4">
      <p className="display text-xl font-bold text-balance" style={{ color: 'var(--ink)' }}>{title}</p>
      <p className="text-sm mt-2 max-w-sm mx-auto text-pretty" style={{ color: 'var(--muted)' }}>{text}</p>
      {children && <div className="mt-5 flex flex-col items-center">{children}</div>}
    </div>
  )
}
