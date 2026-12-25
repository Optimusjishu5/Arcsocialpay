'use client'

// ── Turso-backed persistent chat (Next.js App Router) ────────────────────────
// Local appStore stays the realtime source of truth (instant UX + offline).
// This hook adds server persistence on top when Turso is configured:
//
//  0. The wallet signs in once (a free signature) so the server knows who is asking.
//  1. On sign-in: GET /api/conversations + /api/messages → only this wallet's chats come back
//  2. On local chat writes: POST through to /api/* (fire-and-forget, debounced)
//  3. When Turso is NOT configured: no sign-in, no requests; localStorage path unchanged
//
// Everything is tied to the connected wallet: switching or disconnecting drops the old sign-in,
// the old wallet's chats leave memory (see appStore.setActiveWallet) and the new wallet's chats
// are fetched again from scratch.
//
// Mount once globally (App.tsx) — not per view — to avoid duplicate sync loops.

import { useEffect, useRef, useState } from 'react'
import { useAccount, useSignTypedData, useSwitchChain } from 'wagmi'
import { appStore } from '@/store/appStore'
import { ARC_CHAIN_ID } from '@/chains'
import {
  authedFetch, clearSession, readSession, registerSignInRetry, setChatAuthError, setChatAuthState, signInOnce,
  type ChatSession, type SignTyped,
} from '@/lib/chatSession'
import { announceMessage, isViewing, loadSeen, saveSeen } from '@/lib/incomingAlerts'
import type { Conversation, Message } from '@/types/index'
import { startPoller } from '../lib/poller'

async function safeJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>
  } catch {
    return {}
  }
}

function toConversation(raw: unknown): Conversation | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  if (typeof c.id !== 'string') return null
  return {
    id: c.id,
    participants: Array.isArray(c.participants) ? (c.participants as string[]) : [],
    lastMessage: (c.lastMessage ?? undefined) as Conversation['lastMessage'],
    unreadCount: typeof c.unreadCount === 'number' ? c.unreadCount : 0,
    createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
    isGroup: !!(c.isGroup ?? c.is_group),
    groupId: typeof c.groupId === 'string' ? c.groupId : undefined,
  }
}

function toMessage(raw: unknown): Message | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (typeof m.id !== 'string') return null
  const convId =
    typeof m.conversationId === 'string'
      ? m.conversationId
      : typeof m.conversation_id === 'string'
        ? (m.conversation_id as string)
        : ''
  if (!convId) return null
  return {
    id: m.id,
    conversationId: convId,
    senderAddress: String(m.senderAddress ?? m.sender_address ?? ''),
    content: String(m.content ?? ''),
    createdAt: typeof m.createdAt === 'number' ? m.createdAt : Number(m.created_at) || Date.now(),
    status: (m.status as Message['status']) ?? 'sent',
    replyToId:
      typeof m.replyToId === 'string'
        ? m.replyToId
        : typeof m.reply_to_id === 'string'
          ? (m.reply_to_id as string)
          : undefined,
    paymentTx: (m.paymentTx ?? m.payment_tx ?? undefined) as Message['paymentTx'],
    signature: typeof m.signature === 'string' ? m.signature : undefined,
  }
}

/** A message that still is not saved after this many tries stays on this device only. */
const MAX_UPLOAD_TRIES = 60
const BASELINE_QUIET_MS = 24 * 60 * 60 * 1000
/** Fired to ask for an immediate check for new messages. */
export const POLL_NOW_EVENT = 'socialpay:poll-now'

/** True the first time this wallet needs a sign-in in this tab. Later the person asks with the "Sign in" button. */
function firstAsk(address: string): boolean {
  const key = `socialpay:signin-asked:${address.toLowerCase()}`
  try {
    if (sessionStorage.getItem(key)) return false
    sessionStorage.setItem(key, '1')
  } catch {
    /* storage unavailable: ask once per page load */
  }
  return true
}

export function usePersistentChat(address: string | undefined) {
  const { chainId } = useAccount()
  const { signTypedDataAsync } = useSignTypedData()
  const { switchChainAsync } = useSwitchChain()
  const [session, setSession] = useState<ChatSession | null>(null)
  const [attempt, setAttempt] = useState(0)
  const postedConvs = useRef<Set<string>>(new Set())
  const postedMsgs = useRef<Set<string>>(new Set())
  // How many times each message has failed to upload, so a message the server never accepts is not retried forever.
  const uploadTries = useRef<Map<string, number>>(new Map())
  const chainRef = useRef(chainId)
  chainRef.current = chainId
  // The wallet signs in once, right after it connects, and the sign-in then lasts weeks on this device.
  // Messages never ask again; "Sign in" only appears if that one request was declined or has expired.
  const askFor = useRef<string | null>(null)
  // Set by "Sign in" / "Ask again": start a brand new request instead of joining one that may be stuck.
  const fresh = useRef(false)
  const addressRef = useRef(address)
  addressRef.current = address

  // 0) Sign in for this wallet. A new wallet always starts from nothing.
  useEffect(() => {
    postedConvs.current = new Set()
    postedMsgs.current = new Set()
    uploadTries.current = new Map()
    setSession(null)
    if (!address) { setChatAuthState('off'); return }
    let cancelled = false
    registerSignInRetry(() => { askFor.current = address.toLowerCase(); fresh.current = true; setAttempt((n) => n + 1) })

    void (async () => {
      let configured = false
      try {
        const res = await fetch('/api/health')
        if (res.ok) configured = !!((await res.json()) as { turso?: { configured?: boolean } })?.turso?.configured
      } catch {
        /* no server routes (static host) or offline: chats stay on this device */
      }
      if (cancelled) return
      if (!configured) { setChatAuthState('off'); return }

      let s = readSession(address)
      if (!s) {
        // Signing in happens right after the wallet connects, once. If it is declined it is not repeated on its own.
        if (askFor.current !== address.toLowerCase() && !firstAsk(address)) { setChatAuthState('idle'); return }
        setChatAuthState('signing')
        setChatAuthError('')
        const sign: SignTyped = async (args) => {
          // Wallets only sign typed data for the chain named in the request.
          if (chainRef.current !== ARC_CHAIN_ID) await switchChainAsync({ chainId: ARC_CHAIN_ID })
          return signTypedDataAsync(args as unknown as Parameters<typeof signTypedDataAsync>[0])
        }
        const startFresh = fresh.current
        fresh.current = false
        try {
          s = await signInOnce(address, sign, startFresh)
        } catch (e) {
          // The page can re-render while the wallet app is open; only report for the wallet still connected.
          if (addressRef.current?.toLowerCase() !== address.toLowerCase()) return
          const raw = String((e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message ?? '')
          const code = (e as { code?: number })?.code
          if (raw === 'unavailable') { setChatAuthState('unavailable'); return }
          setChatAuthError(
            code === 4001 || /reject|denied|cancel/i.test(raw) ? 'The request was cancelled in your wallet.'
              : raw.startsWith('refused: ') ? raw.slice('refused: '.length)
              : raw.slice(0, 140) || 'The wallet did not return a signature.',
          )
          setChatAuthState('declined')
          return
        }
      }
      // Apply the result even if this run was replaced meanwhile, as long as the same wallet is connected.
      if (addressRef.current?.toLowerCase() !== address.toLowerCase()) return
      setChatAuthState('ready')
      setSession(s)
    })()

    return () => {
      cancelled = true
      registerSignInRetry(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, attempt])

  // A request the server turned down because the sign-in is no longer valid.
  const expired = (res: Response): boolean => {
    if (res.status !== 401) return false
    clearSession()
    setSession(null)
    setChatAuthError('Your sign-in expired. Sign in again to continue.')
    setChatAuthState('declined')
    return true
  }

  // 1) Hydrate from the server: only this wallet's conversations come back.
  useEffect(() => {
    if (!address || !session || session.address !== address.toLowerCase()) return
    const me = address.toLowerCase()
    let cancelled = false
    const stale = () => cancelled || appStore.getActiveWallet() !== me

    void (async () => {
      try {
        const convRes = await authedFetch(session, '/api/conversations')
        if (expired(convRes) || !convRes.ok) return
        const convJson = await safeJson(convRes)
        if (stale()) return
        if (convJson.configured === false) return // Turso not set — keep local-only
        const convs = Array.isArray(convJson.conversations)
          ? (convJson.conversations as unknown[]).map(toConversation).filter((c): c is Conversation => !!c)
          : []
        if (convs.length > 0) appStore.importConversations(convs, me)
        for (const conv of convs) postedConvs.current.add(conv.id)

        // Fetch messages per conversation (bounded: max 30 recent convs)
        for (const c of convs.slice(0, 30)) {
          if (stale()) break
          try {
            const msgRes = await authedFetch(session, `/api/messages?conversationId=${encodeURIComponent(c.id)}`)
            if (expired(msgRes)) break
            if (!msgRes.ok) continue
            const msgJson = await safeJson(msgRes)
            if (stale()) break
            if (msgJson.configured === false) break
            const msgs = Array.isArray(msgJson.messages)
              ? (msgJson.messages as unknown[]).map(toMessage).filter((m): m is Message => !!m)
              : []
            if (msgs.length > 0) {
              appStore.importMessages(c.id, msgs, me)
              for (const m of msgs) postedMsgs.current.add(m.id)
            }
          } catch {
            // per-conv failure must not break other convs
          }
        }
      } catch {
        // offline / server down — local store remains usable
      }
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, session])

  // 2) Write-through: persist this wallet's new local conversations/messages
  useEffect(() => {
    if (!address || !session || session.address !== address.toLowerCase()) return
    const me = address.toLowerCase()
    let timer: ReturnType<typeof setTimeout> | null = null

    const sync = () => {
      if (timer) return
      timer = setTimeout(() => {
        timer = null
        void (async () => {
          try {
            if (appStore.getActiveWallet() !== me) return
            const state = appStore.getState()
            const myConvs = state.conversations.filter((c) => (c.participants ?? []).some((p) => p.toLowerCase() === me))
            for (const c of myConvs.slice(0, 100)) {
              if (postedConvs.current.has(c.id)) continue
              postedConvs.current.add(c.id)
              const res = await authedFetch(session, '/api/conversations', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  id: c.id,
                  participants: c.participants,
                  createdAt: c.createdAt,
                  isGroup: c.isGroup,
                  groupId: c.groupId,
                  unreadCount: c.unreadCount ?? 0,
                }),
              }).catch(() => null)
              if (!res || !res.ok) postedConvs.current.delete(c.id)
              if (res && expired(res)) return
            }
            for (const [convId, list] of Object.entries(state.messages)) {
              for (const m of list.slice(-50)) {
                // Only messages this wallet sent are uploaded; the server rejects anything else.
                if (postedMsgs.current.has(m.id) || m.senderAddress.toLowerCase() !== me) continue
                postedMsgs.current.add(m.id)
                const res = await authedFetch(session, '/api/messages', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({
                    id: m.id,
                    conversationId: convId,
                    senderAddress: m.senderAddress,
                    content: m.content,
                    createdAt: m.createdAt,
                    status: m.status,
                    replyToId: m.replyToId,
                    paymentTx: m.paymentTx ?? null,
                    signature: m.signature,
                  }),
                }).catch(() => null)
                if (res?.ok) { uploadTries.current.delete(m.id); continue }
                if (res && expired(res)) { postedMsgs.current.delete(m.id); return }
                // Refused for good (not allowed, not valid, too long): asking again would give the same answer.
                if (res && (res.status === 400 || res.status === 403 || res.status === 413)) continue
                // Not saved yet: a payment the node does not show yet, a chat the server has not got yet, a busy
                // server or no connection. Send it again on a later pass, up to a limit, and pause this pass.
                const tries = (uploadTries.current.get(m.id) ?? 0) + 1
                uploadTries.current.set(m.id, tries)
                if (tries < MAX_UPLOAD_TRIES) postedMsgs.current.delete(m.id)
                if (!res || res.status === 503 || res.status === 429 || res.status >= 500) return
              }
            }
          } catch {
            // best-effort only
          }
        })()
      }, 800)
    }

    // Poll-based write-through (appStore is event-based without subscribe API).
    // 2s interval is cheap (only POSTs deltas) and avoids patching every caller.
    const stopSync = startPoller(sync, { baseMs: 2000, idleFactor: 1, runOnHide: true })
    return () => {
      if (timer) clearTimeout(timer)
      stopSync()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, session])

  // 3) Incoming: poll the server so messages sent by the other side appear without a manual
  //    refresh. Fresh inbound messages bump unread + raise a notification.
  useEffect(() => {
    if (!address || !session || session.address !== address.toLowerCase()) return
    const me = address.toLowerCase()
    let disabled = false
    let inFlight = false
    let cancelled = false
    const stale = () => cancelled || appStore.getActiveWallet() !== me
    // Messages already announced for this wallet (kept on the device, so a reload does not repeat them).
    const seen = loadSeen(me) ?? new Set<string>()
    let baseline = loadSeen(me) === null
    let seenChanged = false

    const tick = () => {
      if (disabled || inFlight || stale()) return
      inFlight = true
      void (async () => {
        try {
          const convRes = await authedFetch(session, '/api/conversations')
          if (expired(convRes)) { disabled = true; return }
          if (!convRes.ok) return
          const convJson = await safeJson(convRes)
          if (stale()) return
          if (convJson.configured === false) {
            disabled = true
            return
          }
          const convs = Array.isArray(convJson.conversations)
            ? (convJson.conversations as unknown[]).map(toConversation).filter((c): c is Conversation => !!c)
            : []
          if (convs.length > 0) appStore.importConversations(convs, me)
          // Server convs plus local-only ones (not yet posted).
          const ids = new Set(convs.map((c) => c.id))
          for (const c of appStore.getState().conversations) {
            if ((c.participants ?? []).some((p) => p.toLowerCase() === me)) ids.add(c.id)
          }
          for (const id of [...ids].slice(0, 30)) {
            if (stale()) return
            try {
              const msgRes = await authedFetch(session, `/api/messages?conversationId=${encodeURIComponent(id)}`)
              if (expired(msgRes)) { disabled = true; return }
              if (!msgRes.ok) continue // a local-only chat the server does not have yet
              const msgJson = await safeJson(msgRes)
              if (stale()) return
              if (msgJson.configured === false) {
                disabled = true
                break
              }
              const msgs = Array.isArray(msgJson.messages)
                ? (msgJson.messages as unknown[]).map(toMessage).filter((m): m is Message => !!m)
                : []
              if (msgs.length === 0) continue
              appStore.importMessages(id, msgs, me)
              for (const m of msgs) postedMsgs.current.add(m.id)
              const inbound = msgs.filter((m) => m.senderAddress.toLowerCase() !== me)
              if (inbound.length === 0) continue
              // The very first pass for a wallet quietly records anything older than a day, so old chats do not
              // all ring at once. Messages from the last day still show up as new.
              if (baseline) {
                for (const m of inbound) if (Date.now() - m.createdAt > BASELINE_QUIET_MS) { seen.add(m.id); seenChanged = true }
              }
              const fresh = inbound.filter((m) => !seen.has(m.id))
              if (fresh.length === 0) continue
              for (const m of fresh) seen.add(m.id)
              seenChanged = true
              // Already looking at this chat: no alert, just keep it read.
              if (isViewing(id)) { appStore.markConversationRead(id); continue }
              for (let i = 0; i < fresh.length; i++) appStore.bumpConversationUnread(id)
              const latest = fresh[fresh.length - 1]
              const preview = latest.paymentTx ? `Sent you ${latest.paymentTx.amount} USDC` : latest.content.slice(0, 120)
              announceMessage({ convId: id, from: latest.senderAddress, preview, count: fresh.length })
              appStore.addNotification({
                type: 'message',
                fromAddress: latest.senderAddress,
                targetId: id,
                content: preview,
                createdAt: Date.now(),
              })
            } catch {
              // per-conv failure must not break other convs
            }
          }
          // A whole pass finished: remember what was seen, and stop treating messages as "already there".
          if (!stale() && (seenChanged || baseline)) { saveSeen(me, seen); seenChanged = false; baseline = false }
        } catch {
          // offline / server down — retry on next tick
        } finally {
          inFlight = false
        }
      })()
    }

    tick()
    const stop = startPoller(tick, { baseMs: 4000 })
    // Coming back to the app (or the phone waking up) checks for new messages straight away.
    const wake = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', wake)
    // The Notifications screen asks for a fresh check when it opens.
    window.addEventListener(POLL_NOW_EVENT, wake)
    window.addEventListener('online', wake)
    return () => {
      cancelled = true
      stop()
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener(POLL_NOW_EVENT, wake)
      window.removeEventListener('online', wake)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, session])
}
