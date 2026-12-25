// ── Application state store (in-memory + localStorage + Turso sync) ───────
// Messaging, social, groups, profiles, and notifications are off-chain app
// data. Local store is the realtime source of truth; chat conversations and
// messages additionally persist to Turso (LibSQL) via app/api/* when
// TURSO_DATABASE_URL + TURSO_AUTH_TOKEN are set (see usePersistentChat).
// All financial transactions go through the real blockchain (Arc Mainnet).

import { readThemeChoice, saveThemeChoice } from '../lib/themeChoice'
import { applyReaction } from '../../lib/reactions'
import { useState, useEffect, useCallback, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { getAddress } from 'viem'
import type {
  UserProfile, Post, Comment, Message, Conversation,
  Group, TxRecord, Notification, PaymentMessage,
} from '../types/index'
import { generateId } from '../utils/format'

const STORAGE_KEY = 'arc-socialpay-v1'

/** Conversation ids are unguessable (128 random bits), so an id can't be found by trying values. */
function secureId(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
const STORE_VERSION = 1

// ── Address helpers (normalize on ingress, compare case-insensitively) ─────

function normalizeAddress(addr: string): string {
  if (!addr) return addr
  try {
    return getAddress(addr)
  } catch {
    return addr.toLowerCase()
  }
}

function sameAddress(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false
  try {
    return getAddress(a) === getAddress(b)
  } catch {
    return a.toLowerCase() === b.toLowerCase()
  }
}

function includesAddress(list: readonly string[] | undefined, addr: string): boolean {
  if (!list || !addr) return false
  return list.some((x) => sameAddress(x, addr))
}

interface AppState {
  version: number
  profiles: Record<string, UserProfile>
  posts: Post[]
  comments: Comment[]
  conversations: Conversation[]
  messages: Record<string, Message[]> // conversationId -> messages
  groups: Group[]
  txHistory: TxRecord[]
  notifications: Notification[]
  followMap: Record<string, string[]> // address -> following addresses
  theme: 'light' | 'dark'
  currentUserAddress: string | null
}

function defaultState(): AppState {
  return {
    version: STORE_VERSION,
    profiles: {},
    posts: [],
    comments: [],
    conversations: [],
    messages: {},
    groups: [],
    txHistory: [],
    notifications: [],
    followMap: {},
    theme: readThemeChoice(),
    currentUserAddress: null,
  }
}

function loadState(): AppState {
  const fallback = defaultState()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<AppState> & Record<string, unknown>
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback
    // Version key: reject future/unknown versions, migrate missing version.
    if (parsed.version !== undefined && parsed.version !== STORE_VERSION) return fallback
    const profilesValid =
      parsed.profiles && typeof parsed.profiles === 'object' && !Array.isArray(parsed.profiles)
    const messagesValid =
      parsed.messages && typeof parsed.messages === 'object' && !Array.isArray(parsed.messages)
    const followMapValid =
      parsed.followMap && typeof parsed.followMap === 'object' && !Array.isArray(parsed.followMap)
    const groupsRaw = Array.isArray(parsed.groups) ? parsed.groups : []
    return {
      version: STORE_VERSION,
      profiles: profilesValid ? (parsed.profiles as AppState['profiles']) : {},
      posts: Array.isArray(parsed.posts) ? (parsed.posts as AppState['posts']) : [],
      comments: Array.isArray(parsed.comments) ? (parsed.comments as AppState['comments']) : [],
      conversations: Array.isArray(parsed.conversations)
        ? (parsed.conversations as AppState['conversations'])
        : [],
      messages: messagesValid ? (parsed.messages as AppState['messages']) : {},
      groups: groupsRaw
        .filter((g): g is Group => !!g && typeof g === 'object')
        .map((g) => ({
          ...g,
          invitedAddresses: Array.isArray((g as Group).invitedAddresses)
            ? (g as Group).invitedAddresses
            : [],
        })),
      txHistory: Array.isArray(parsed.txHistory) ? (parsed.txHistory as AppState['txHistory']) : [],
      notifications: Array.isArray(parsed.notifications)
        ? (parsed.notifications as AppState['notifications'])
        : [],
      followMap: followMapValid ? (parsed.followMap as AppState['followMap']) : {},
      // The saved theme field is ignored on purpose: only an explicit choice (see themeChoice.ts) can turn dark mode on.
      theme: readThemeChoice(),
      currentUserAddress:
        typeof parsed.currentUserAddress === 'string' || parsed.currentUserAddress === null
          ? (parsed.currentUserAddress as string | null)
          : null,
    }
  } catch {
    return fallback
  }
}

function saveState(state: AppState): void {
  tryPersist(state)
}

const TX_HISTORY_CAP = 1000
const MESSAGES_PER_CONV_CAP = 500
const SAVE_DEBOUNCE_MS = 200

function capState(state: AppState): AppState {
  const messages = state.messages ?? {}
  const txHistory = state.txHistory ?? []
  let messagesChanged = false
  let cappedMessages: AppState['messages'] | undefined
  for (const convId of Object.keys(messages)) {
    const list = messages[convId]
    if (list && list.length > MESSAGES_PER_CONV_CAP) {
      if (!cappedMessages) cappedMessages = { ...messages }
      cappedMessages[convId] = list.slice(-MESSAGES_PER_CONV_CAP)
      messagesChanged = true
    }
  }
  if (txHistory.length <= TX_HISTORY_CAP && !messagesChanged) return state
  return {
    ...state,
    txHistory: txHistory.length > TX_HISTORY_CAP ? txHistory.slice(0, TX_HISTORY_CAP) : txHistory,
    messages: cappedMessages ?? messages,
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
let pendingState: AppState | null = null
let lastQuotaToastAt = 0

// ── Private data is kept per wallet ─────────────────────────────────────────
// Conversations, messages and notifications belong to one wallet. They live in memory only for the
// wallet that is connected right now (`activeWallet`) and are saved in that wallet's own storage
// entry. Posts, profiles and other public data stay in the shared entry. Switching or disconnecting
// swaps the private part immediately and nothing is deleted: a wallet's history is still there
// the next time that wallet connects.

const PRIVATE_PREFIX = `${STORAGE_KEY}:private:`
const UNASSIGNED_KEY = `${PRIVATE_PREFIX}unassigned`

interface PrivateSlice {
  conversations: Conversation[]
  messages: Record<string, Message[]>
  notifications: Notification[]
}

let activeWallet: string | null = null

/**
 * A message sent from this device is also filed in the stored entry of the other people in the chat,
 * so when one of them connects here later they find it (they are authorized participants). It goes
 * to their saved entry only; it never enters memory while another wallet is connected.
 */
function mirrorToOtherParticipants(conv: Conversation, msg: Message): void {
  try {
    for (const p of conv.participants ?? []) {
      const key = String(p).toLowerCase()
      if (key === activeWallet) continue
      const b = readBucket(PRIVATE_PREFIX + key)
      const existing = b.conversations.find((c) => c.id === conv.id)
      const copy: Conversation = { ...(existing ?? conv), lastMessage: msg, unreadCount: (existing?.unreadCount ?? 0) + 1 }
      b.conversations = existing ? b.conversations.map((c) => (c.id === conv.id ? copy : c)) : [copy, ...b.conversations]
      const list = b.messages[conv.id] ?? []
      if (!list.some((m) => m.id === msg.id)) b.messages[conv.id] = [...list, msg]
      writeBucket(PRIVATE_PREFIX + key, b)
    }
  } catch {
    // Storage unavailable: the sender's own copy is unaffected.
  }
}

const emptySlice = (): PrivateSlice => ({ conversations: [], messages: {}, notifications: [] })
const sliceOf = (s: AppState): PrivateSlice => ({ conversations: s.conversations, messages: s.messages, notifications: s.notifications })

function readBucket(key: string): PrivateSlice {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return emptySlice()
    const p = JSON.parse(raw) as Partial<PrivateSlice>
    return {
      conversations: Array.isArray(p.conversations) ? p.conversations : [],
      messages: p.messages && typeof p.messages === 'object' && !Array.isArray(p.messages) ? p.messages : {},
      notifications: Array.isArray(p.notifications) ? p.notifications : [],
    }
  } catch {
    return emptySlice()
  }
}

function writeBucket(key: string, slice: PrivateSlice): void {
  localStorage.setItem(key, JSON.stringify(slice))
}

/** Only the part of the state that is safe to share between wallets in this browser. */
function publicPart(s: AppState): AppState {
  return { ...s, conversations: [], messages: {}, notifications: [] }
}

function tryPersist(state: AppState): void {
  try {
    const capped = capState(state)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(publicPart(capped)))
    if (activeWallet) writeBucket(PRIVATE_PREFIX + activeWallet, sliceOf(capped))
  } catch (e) {
    const isQuota =
      (e instanceof DOMException &&
        (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED')) ||
      (typeof e === 'object' && e !== null && 'code' in e && (e as { code?: number }).code === 22) ||
      String((e as Error)?.message ?? e).toLowerCase().includes('quota')
    if (isQuota) {
      const now = Date.now()
      if (now - lastQuotaToastAt > 5_000) {
        lastQuotaToastAt = now
        try {
          toast.error('Local storage is full — oldest history was trimmed.')
        } catch {
          /* ignore toast failures */
        }
      }
    }
  }
}

function scheduleSave(state: AppState): void {
  pendingState = state
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    const toSave = pendingState ?? state
    pendingState = null
    tryPersist(toSave)
  }, SAVE_DEBOUNCE_MS)
}

// ── Singleton state with event-based updates ────────────────────────────────

let globalState: AppState = capState(loadState())
const listeners = new Set<() => void>()
/** Profiles just saved on this device (address -> time). A server answer that was already on its way must not undo them. */
const justSaved = new Map<string, number>()
const JUST_SAVED_MS = 10_000

/**
 * One-time move of chats saved by earlier versions (all wallets mixed in one entry) into per-wallet
 * entries. A conversation goes to every wallet that is in it, so each person keeps their history and
 * nobody gets someone else's. Nothing is deleted.
 */
export function splitLegacyPrivateData(state: AppState, read: (key: string) => PrivateSlice = readBucket): Map<string, PrivateSlice> {
  const buckets = new Map<string, PrivateSlice>()
  const bucket = (key: string) => {
    let b = buckets.get(key)
    if (!b) { b = read(key); buckets.set(key, b) }
    return b
  }
  const addConv = (b: PrivateSlice, c: Conversation) => {
    if (!b.conversations.some((x) => x.id === c.id)) b.conversations.push(c)
  }
  for (const c of state.conversations) {
    for (const p of c.participants ?? []) {
      const b = bucket(PRIVATE_PREFIX + String(p).toLowerCase())
      addConv(b, c)
      const have = new Map((b.messages[c.id] ?? []).map((m) => [m.id, m]))
      for (const m of state.messages[c.id] ?? []) have.set(m.id, m)
      b.messages[c.id] = [...have.values()].sort((x, y) => x.createdAt - y.createdAt)
    }
  }
  const owner = state.currentUserAddress ? PRIVATE_PREFIX + state.currentUserAddress.toLowerCase() : UNASSIGNED_KEY
  const convById = new Map(state.conversations.map((c) => [c.id, c]))
  for (const n of state.notifications) {
    const conv = n.type === 'message' && n.targetId ? convById.get(n.targetId) : undefined
    // A message alert goes to the people in that chat other than its sender; anything else to the last user.
    const targets = conv
      ? (conv.participants ?? []).filter((p) => String(p).toLowerCase() !== String(n.fromAddress).toLowerCase()).map((p) => PRIVATE_PREFIX + String(p).toLowerCase())
      : [owner]
    for (const key of targets.length ? targets : [owner]) {
      const b = bucket(key)
      if (!b.notifications.some((x) => x.id === n.id)) b.notifications.push(n)
    }
  }
  return buckets
}

function migrateLegacyPrivateData(): void {
  try {
    const s = globalState
    if (s.conversations.length === 0 && Object.keys(s.messages).length === 0 && s.notifications.length === 0) return
    const buckets = splitLegacyPrivateData(s)
    // Write every wallet's entry first; only then drop the mixed copy from the shared entry.
    for (const [key, b] of buckets) writeBucket(key, b)
    globalState = { ...s, conversations: [], messages: {}, notifications: [] }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(publicPart(globalState)))
  } catch {
    // If storage is unavailable the data stays where it was; nothing is lost.
  }
}
if (typeof localStorage !== 'undefined') migrateLegacyPrivateData()

function notify() {
  listeners.forEach((fn) => fn())
}

/** True when two values hold the same data, even if they are different objects. */
function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  const sameItem = (x: unknown, y: unknown) => Object.is(x, y) || JSON.stringify(x) === JSON.stringify(y)
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((x, i) => sameItem(x, b[i]))
  }
  const ra = a as Record<string, unknown>
  const rb = b as Record<string, unknown>
  const keys = Object.keys(ra)
  if (keys.length !== Object.keys(rb).length) return false
  return keys.every((k) => k in rb && sameItem(ra[k], rb[k]))
}

/**
 * Keeps the old object for every part of the state that did not really change, so a poll that brings
 * back the same data triggers no re-render and no save. Returns `prev` itself when nothing changed.
 */
export function stabilise(prev: AppState, next: AppState): AppState {
  let changed = false
  const out = { ...next } as Record<string, unknown>
  for (const k of Object.keys(next) as (keyof AppState)[]) {
    if (sameData(prev[k], next[k])) out[k] = prev[k]
    else changed = true
  }
  return changed ? (out as unknown as AppState) : prev
}

function setState(updater: (prev: AppState) => AppState): void {
  // Bound in-memory growth additively (persist layer also caps before write).
  const next = stabilise(globalState, capState(updater(globalState)))
  if (next === globalState) return
  globalState = next
  scheduleSave(globalState)
  notify()
}

// Best-effort cross-tab merge: adopt incoming persisted state when it changes.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY || !e.newValue) return
    try {
      const incoming = JSON.parse(e.newValue) as Partial<AppState>
      if (typeof incoming !== 'object' || incoming === null) return
      // The shared entry never holds private data, so keep what is in memory for the connected wallet.
      globalState = capState({ ...globalState, ...incoming, ...sliceOf(globalState) } as AppState)
      notify()
    } catch {
      /* ignore malformed cross-tab payloads */
    }
  })
}

// ── Public store API ────────────────────────────────────────────────────────

/** Message ids with a reaction chosen on this device that the server may not have yet (until ms). */
const reactionHold = new Map<string, number>()

/**
 * The newest of several candidate "last messages". A missing one, or one with no valid time, is skipped, and a tie keeps
 * the earlier candidate. A conversation preview therefore never goes back to an older message or to nothing.
 */
export function newestMessage(...candidates: (Message | null | undefined)[]): Message | undefined {
  let best: Message | undefined
  for (const m of candidates) {
    if (!m || typeof m !== 'object' || typeof m.createdAt !== 'number' || !Number.isFinite(m.createdAt)) continue
    if (!best || m.createdAt > best.createdAt) best = m
  }
  return best
}

export const appStore = {
  getState: () => globalState,

  /** Calls `fn` after every change to the store. Returns the unsubscribe function. */
  subscribe(fn: () => void): () => void {
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  },

  /** The wallet whose private data is loaded right now (lowercase), or null when nobody is connected. */
  getActiveWallet: (): string | null => activeWallet,

  /**
   * Switches the private data (conversations, messages, notifications) to the given wallet at once.
   * The previous wallet's data is saved under that wallet and leaves memory, so it can never be shown
   * to the next wallet. Call with null on disconnect.
   */
  setActiveWallet(address: string | null | undefined) {
    const next = address ? address.toLowerCase() : null
    if (next === activeWallet) return
    // Write out anything still waiting to be saved while the old wallet is still the active one.
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
    if (pendingState) { const p = pendingState; pendingState = null; tryPersist(p) }
    else if (activeWallet) { try { writeBucket(PRIVATE_PREFIX + activeWallet, sliceOf(globalState)) } catch { /* storage unavailable */ } }
    activeWallet = next
    const loaded = next ? readBucket(PRIVATE_PREFIX + next) : emptySlice()
    globalState = { ...globalState, ...loaded, currentUserAddress: address ? normalizeAddress(address) : null }
    scheduleSave(globalState)
    notify()
  },

  // Theme
  setTheme(theme: 'light' | 'dark') {
    saveThemeChoice(theme)
    setState((s) => ({ ...s, theme }))
  },

  // Profiles — secure form is upsertProfile(caller, updates) with
  // updates.address === caller. Legacy single-arg form is preserved for
  // local-only compat and normalizes on ingress.
  upsertProfile(
    callerOrProfile: string | (Partial<UserProfile> & { address: string }),
    updates?: Partial<UserProfile> & { address: string },
  ): boolean {
    if (typeof callerOrProfile === 'string' && updates) {
      const caller = normalizeAddress(callerOrProfile)
      const target = normalizeAddress(updates.address)
      if (!sameAddress(caller, target)) return false
      const key = target
      const merged: UserProfile = {
        ...(globalState.profiles[key] as UserProfile | undefined),
        ...updates,
        address: key,
      } as UserProfile
      setState((s) => ({
        ...s,
        profiles: { ...s.profiles, [key]: merged },
      }))
      return true
    }
    const profile = callerOrProfile as Partial<UserProfile> & { address: string }
    const key = normalizeAddress(profile.address)
    setState((s) => ({
      ...s,
      profiles: {
        ...s.profiles,
        [key]: { ...(s.profiles[key] as UserProfile | undefined), ...profile, address: key } as UserProfile,
      },
    }))
    return true
  },

  /** Call right after a profile edit was saved, so a poll that started earlier cannot bring the old picture back. */
  markProfileSaved(address: string) {
    justSaved.set(normalizeAddress(address).toLowerCase(), Date.now())
  },

  getProfile(address: string): UserProfile | undefined {
    if (!address) return undefined
    const key = normalizeAddress(address)
    return (
      globalState.profiles[key] ??
      globalState.profiles[address] ??
      Object.entries(globalState.profiles).find(([k]) => sameAddress(k, address))?.[1]
    )
  },

  ensureProfile(address: string): UserProfile {
    const key = normalizeAddress(address)
    const existing =
      globalState.profiles[key] ??
      Object.entries(globalState.profiles).find(([k]) => sameAddress(k, address))?.[1]
    if (existing) return existing
    const profile: UserProfile = {
      address: key,
      username: key.slice(0, 6) + '...' + key.slice(-4),
      bio: '',
      avatarSeed: key,
      followerCount: 0,
      followingCount: 0,
      createdAt: Date.now(),
    }
    setState((s) => ({
      ...s,
      profiles: { ...s.profiles, [key]: profile },
    }))
    return profile
  },

  // Posts — edit/delete require authorAddress === caller.
  addPost(authorAddress: string, content: string): Post {
    const author = normalizeAddress(authorAddress)
    const post: Post = {
      id: generateId(),
      authorAddress: author,
      content,
      createdAt: Date.now(),
      likeCount: 0,
      commentCount: 0,
      repostCount: 0,
      likes: [],
      reposts: [],
    }
    setState((s) => ({ ...s, posts: [post, ...s.posts] }))
    return post
  },

  editPost(id: string, content: string, caller?: string): boolean {
    const post = globalState.posts.find((p) => p.id === id)
    if (!post) return false
    // Caller check: deny when caller is missing or not the author.
    if (!caller || !sameAddress(post.authorAddress, caller)) return false
    setState((s) => ({
      ...s,
      posts: s.posts.map((p) => (p.id === id ? { ...p, content, editedAt: Date.now() } : p)),
    }))
    return true
  },

  deletePost(id: string, caller?: string): boolean {
    const post = globalState.posts.find((p) => p.id === id)
    if (!post) return false
    if (!caller || !sameAddress(post.authorAddress, caller)) return false
    setState((s) => ({
      ...s,
      posts: s.posts.filter((p) => p.id !== id),
    }))
    return true
  },

  toggleLike(postId: string, address: string) {
    const norm = normalizeAddress(address)
    setState((s) => ({
      ...s,
      posts: s.posts.map((p) => {
        if (p.id !== postId) return p
        const hasLiked = includesAddress(p.likes, norm)
        return {
          ...p,
          likes: hasLiked
            ? p.likes.filter((a) => !sameAddress(a, norm))
            : [...p.likes, norm],
          likeCount: hasLiked ? p.likeCount - 1 : p.likeCount + 1,
        }
      }),
    }))
  },

  toggleRepost(postId: string, address: string) {
    const norm = normalizeAddress(address)
    setState((s) => {
      const post = s.posts.find((p) => p.id === postId)
      if (!post) return s
      const hasReposted = includesAddress(post.reposts, norm)
      let newPosts = s.posts.map((p) => {
        if (p.id !== postId) return p
        return {
          ...p,
          reposts: hasReposted
            ? p.reposts.filter((a) => !sameAddress(a, norm))
            : [...p.reposts, norm],
          repostCount: hasReposted ? p.repostCount - 1 : p.repostCount + 1,
        }
      })
      if (!hasReposted) {
        const repost: Post = {
          id: generateId(),
          authorAddress: norm,
          content: post.content,
          createdAt: Date.now(),
          likeCount: 0,
          commentCount: 0,
          repostCount: 0,
          repostOf: postId,
          likes: [],
          reposts: [],
        }
        newPosts = [repost, ...newPosts]
      }
      return { ...s, posts: newPosts }
    })
  },

  addComment(postId: string, authorAddress: string, content: string): Comment {
    const author = normalizeAddress(authorAddress)
    const comment: Comment = {
      id: generateId(),
      postId,
      authorAddress: author,
      content,
      createdAt: Date.now(),
    }
    setState((s) => ({
      ...s,
      comments: [...s.comments, comment],
      posts: s.posts.map((p) =>
        p.id === postId ? { ...p, commentCount: p.commentCount + 1 } : p,
      ),
    }))
    return comment
  },

  // Conversations — normalize addresses, dedupe DM case-insensitively.
  getOrCreateConversation(myAddress: string, otherAddress: string): Conversation {
    const me = normalizeAddress(myAddress)
    const other = normalizeAddress(otherAddress)
    // Self-chat: single-participant conversation.
    if (sameAddress(me, other)) {
      const selfExisting = globalState.conversations.find(
        (c) => !c.isGroup && c.participants.length === 1 && sameAddress(c.participants[0], me),
      )
      if (selfExisting) return selfExisting
      const conv: Conversation = {
        id: secureId(),
        participants: [me],
        unreadCount: 0,
        createdAt: Date.now(),
        isGroup: false,
      }
      setState((s) => ({ ...s, conversations: [conv, ...s.conversations] }))
      return conv
    }
    const existing = globalState.conversations.find(
      (c) =>
        !c.isGroup &&
        c.participants.length === 2 &&
        includesAddress(c.participants, me) &&
        includesAddress(c.participants, other),
    )
    if (existing) return existing
    const conv: Conversation = {
      id: secureId(),
      participants: [me, other],
      unreadCount: 0,
      createdAt: Date.now(),
      isGroup: false,
    }
    setState((s) => ({ ...s, conversations: [conv, ...s.conversations] }))
    return conv
  },

  sendMessage(
    conversationId: string,
    senderAddress: string,
    content: string,
    replyToId?: string,
    paymentTx?: PaymentMessage,
    // Pre-signed messages carry the id/timestamp/signature the wallet signed.
    signed?: { id: string; createdAt: number; signature: string },
  ): Message | null {
    const sender = normalizeAddress(senderAddress)
    const conv = globalState.conversations.find((c) => c.id === conversationId)
    if (!conv) return null
    // Caller must be a participant. For group conversations also accept
    // current group members (participants list can be stale).
    const isParticipant = includesAddress(conv.participants, sender)
    let group: Group | undefined
    if (conv.isGroup && conv.groupId) {
      group = globalState.groups.find((g) => g.id === conv.groupId)
      if (!group) return null
      const isMember = includesAddress(group.memberAddresses, sender)
      if (!isParticipant && !isMember) return null
      // Channel admin-only post.
      if (group.type === 'channel' && !includesAddress(group.adminAddresses, sender)) return null
    } else {
      if (!isParticipant) return null
    }
    const msg: Message = {
      id: signed?.id ?? generateId(),
      conversationId,
      senderAddress: sender,
      content,
      createdAt: signed?.createdAt ?? Date.now(),
      status: 'sent',
      replyToId,
      paymentTx,
      signature: signed?.signature,
    }
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: [...(s.messages[conversationId] ?? []), msg],
      },
      conversations: s.conversations.map((c) =>
        c.id === conversationId ? { ...c, lastMessage: msg } : c,
      ),
    }))
    mirrorToOtherParticipants(conv, msg)
    return msg
  },

  deleteMessageForMe(conversationId: string, messageId: string) {
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
          m.id === messageId ? { ...m, deletedForMe: true } : m,
        ),
      },
    }))
  },

  /**
   * Set or clear this wallet's reaction on a message. It shows at once; the server copy
   * catches up, and a refresh that started earlier will not undo it for a few seconds.
   */
  reactToMessage(conversationId: string, messageId: string, wallet: string, emoji: string | null) {
    reactionHold.set(messageId, Date.now() + 8000)
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
          m.id === messageId ? { ...m, reactions: applyReaction(m.reactions, wallet, emoji) } : m,
        ),
      },
    }))
  },

  releaseReactionHold(messageId: string) {
    reactionHold.delete(messageId)
  },

  markConversationRead(conversationId: string) {
    setState((s) => ({
      ...s,
      conversations: s.conversations.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: 0 } : c,
      ),
    }))
  },

  bumpConversationUnread(conversationId: string) {
    setState((s) => ({
      ...s,
      conversations: s.conversations.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: (c.unreadCount ?? 0) + 1 } : c,
      ),
    }))
  },

  updatePaymentMessageStatus(conversationId: string, txHash: string, status: PaymentMessage['status']) {
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
          m.paymentTx?.txHash === txHash
            ? { ...m, paymentTx: { ...m.paymentTx, status } }
            : m,
        ),
      },
    }))
  },

  // Groups
  createGroup(
    ownerAddress: string,
    name: string,
    description: string,
    type: Group['type'],
    isPrivate: boolean,
  ): Group {
    const owner = normalizeAddress(ownerAddress)
    const group: Group = {
      id: generateId(),
      name,
      description,
      type,
      isPrivate,
      ownerAddress: owner,
      adminAddresses: [owner],
      memberAddresses: [owner],
      invitedAddresses: [],
      createdAt: Date.now(),
      avatarSeed: name + owner,
      messageCount: 0,
    }
    const conv: Conversation = {
      id: secureId(),
      participants: [owner],
      unreadCount: 0,
      createdAt: Date.now(),
      isGroup: true,
      groupId: group.id,
    }
    setState((s) => ({
      ...s,
      groups: [group, ...s.groups],
      conversations: [conv, ...s.conversations],
    }))
    return group
  },

  isInvited(groupId: string, address: string): boolean {
    const g = globalState.groups.find((x) => x.id === groupId)
    if (!g || !address) return false
    return includesAddress(g.invitedAddresses ?? [], address)
  },

  inviteToGroup(groupId: string, caller: string, invitee: string): boolean {
    const normCaller = normalizeAddress(caller)
    const normInvitee = normalizeAddress(invitee)
    const g = globalState.groups.find((x) => x.id === groupId)
    if (!g) return false
    if (!includesAddress(g.adminAddresses, normCaller)) return false
    if (includesAddress(g.memberAddresses, normInvitee)) return true
    if (includesAddress(g.invitedAddresses ?? [], normInvitee)) return true
    setState((s) => ({
      ...s,
      groups: s.groups.map((x) =>
        x.id === groupId
          ? { ...x, invitedAddresses: [...(x.invitedAddresses ?? []), normInvitee] }
          : x,
      ),
    }))
    return true
  },

  joinGroup(groupId: string, address: string): boolean {
    const norm = normalizeAddress(address)
    const g = globalState.groups.find((x) => x.id === groupId)
    if (!g) return false
    if (includesAddress(g.memberAddresses, norm)) return true
    // Private groups require an invite (owner/admins bypass via membership).
    if (g.isPrivate && !includesAddress(g.invitedAddresses ?? [], norm)) return false
    setState((s) => ({
      ...s,
      groups: s.groups.map((x) =>
        x.id === groupId && !includesAddress(x.memberAddresses, norm)
          ? { ...x, memberAddresses: [...x.memberAddresses, norm] }
          : x,
      ),
      conversations: s.conversations.map((c) =>
        c.isGroup && c.groupId === groupId && !includesAddress(c.participants, norm)
          ? { ...c, participants: [...c.participants, norm] }
          : c,
      ),
    }))
    return true
  },

  leaveGroup(groupId: string, address: string): boolean {
    const norm = normalizeAddress(address)
    const g = globalState.groups.find((x) => x.id === groupId)
    if (!g) return false
    if (!includesAddress(g.memberAddresses, norm)) return false
    // Prevent owner leaving without transfer.
    if (sameAddress(g.ownerAddress, norm)) return false
    setState((s) => ({
      ...s,
      groups: s.groups.map((x) =>
        x.id === groupId
          ? {
              ...x,
              memberAddresses: x.memberAddresses.filter((a) => !sameAddress(a, norm)),
              adminAddresses: x.adminAddresses.filter((a) => !sameAddress(a, norm)),
            }
          : x,
      ),
      conversations: s.conversations.map((c) =>
        c.isGroup && c.groupId === groupId
          ? { ...c, participants: c.participants.filter((a) => !sameAddress(a, norm)) }
          : c,
      ),
    }))
    return true
  },

  transferOwnership(groupId: string, caller: string, newOwner: string): boolean {
    const normCaller = normalizeAddress(caller)
    const normNew = normalizeAddress(newOwner)
    const g = globalState.groups.find((x) => x.id === groupId)
    if (!g) return false
    if (!sameAddress(g.ownerAddress, normCaller)) return false
    if (!includesAddress(g.memberAddresses, normNew)) return false
    setState((s) => ({
      ...s,
      groups: s.groups.map((x) =>
        x.id === groupId
          ? {
              ...x,
              ownerAddress: normNew,
              adminAddresses: includesAddress(x.adminAddresses, normNew)
                ? x.adminAddresses.map((a) => normalizeAddress(a))
                : [...x.adminAddresses.map((a) => normalizeAddress(a)), normNew],
            }
          : x,
      ),
    }))
    return true
  },

  addAdmin(groupId: string, caller: string, newAdmin: string): boolean {
    const normCaller = normalizeAddress(caller)
    const normNew = normalizeAddress(newAdmin)
    const g = globalState.groups.find((x) => x.id === groupId)
    if (!g) return false
    if (!includesAddress(g.adminAddresses, normCaller)) return false
    if (!includesAddress(g.memberAddresses, normNew)) return false
    if (includesAddress(g.adminAddresses, normNew)) return true
    setState((s) => ({
      ...s,
      groups: s.groups.map((x) =>
        x.id === groupId ? { ...x, adminAddresses: [...x.adminAddresses, normNew] } : x,
      ),
    }))
    return true
  },

  removeMember(groupId: string, caller: string, target: string): boolean {
    const normCaller = normalizeAddress(caller)
    const normTarget = normalizeAddress(target)
    const g = globalState.groups.find((x) => x.id === groupId)
    if (!g) return false
    if (!includesAddress(g.adminAddresses, normCaller)) return false
    // Owner cannot be removed.
    if (sameAddress(g.ownerAddress, normTarget)) return false
    // Only owner can remove an admin.
    if (includesAddress(g.adminAddresses, normTarget) && !sameAddress(g.ownerAddress, normCaller)) {
      return false
    }
    if (!includesAddress(g.memberAddresses, normTarget)) return false
    setState((s) => ({
      ...s,
      groups: s.groups.map((x) =>
        x.id === groupId
          ? {
              ...x,
              memberAddresses: x.memberAddresses.filter((a) => !sameAddress(a, normTarget)),
              adminAddresses: x.adminAddresses.filter((a) => !sameAddress(a, normTarget)),
            }
          : x,
      ),
      conversations: s.conversations.map((c) =>
        c.isGroup && c.groupId === groupId
          ? { ...c, participants: c.participants.filter((a) => !sameAddress(a, normTarget)) }
          : c,
      ),
    }))
    return true
  },

  // Transactions
  addTxRecord(tx: Omit<TxRecord, 'id'>): TxRecord {
    const record: TxRecord = {
      ...tx,
      fromAddress: normalizeAddress(tx.fromAddress),
      toAddress: normalizeAddress(tx.toAddress),
      id: generateId(),
    }
    setState((s) => ({ ...s, txHistory: [record, ...s.txHistory] }))
    return record
  },

  updateTxRecord(txHash: string, updates: Partial<TxRecord>) {
    const { fromAddress, toAddress, ...rest } = updates
    setState((s) => ({
      ...s,
      txHistory: s.txHistory.map((t) =>
        t.txHash === txHash
          ? {
              ...t,
              ...rest,
              ...(fromAddress ? { fromAddress: normalizeAddress(fromAddress) } : {}),
              ...(toAddress ? { toAddress: normalizeAddress(toAddress) } : {}),
            }
          : t,
      ),
    }))
  },

  // ── Tx lifecycle: pending -> confirmed/failed (additive, DATA/INDEXING) ──
  // Single writer pattern:
  //   1. createPendingTxRecord() immediately on hash (dedupes, case-insensitive)
  //   2. confirmTxRecord() / failTxRecord() on receipt (syncs payment messages)
  // addTxRecord/updateTxRecord preserved unchanged. Reuses normalizeAddress/
  // sameAddress from the auth-owned helpers above (no duplicates).
  createPendingTxRecord(
    tx: Omit<TxRecord, 'id' | 'status' | 'timestamp'> & { timestamp?: number }
  ): TxRecord {
    const needle = tx.txHash.toLowerCase()
    const existing = globalState.txHistory.find((t) => t.txHash.toLowerCase() === needle)
    if (existing) return existing
    return appStore.addTxRecord({
      ...tx,
      status: 'pending',
      timestamp: tx.timestamp ?? Date.now(),
    })
  },

  confirmTxRecord(txHash: string, blockNumber?: number) {
    const needle = txHash.toLowerCase()
    setState((s) => ({
      ...s,
      txHistory: s.txHistory.map((t) =>
        t.txHash.toLowerCase() === needle
          ? { ...t, status: 'confirmed' as const, ...(blockNumber !== undefined ? { blockNumber } : {}) }
          : t
      ),
    }))
    appStore.updatePaymentMessageStatusByHash(txHash, 'confirmed')
  },

  failTxRecord(txHash: string, blockNumber?: number) {
    const needle = txHash.toLowerCase()
    setState((s) => ({
      ...s,
      txHistory: s.txHistory.map((t) =>
        t.txHash.toLowerCase() === needle
          ? { ...t, status: 'failed' as const, ...(blockNumber !== undefined ? { blockNumber } : {}) }
          : t
      ),
    }))
    appStore.updatePaymentMessageStatusByHash(txHash, 'failed')
  },

  // Update payment message status across ALL conversations (convId unknown
  // during reconciliation). updatePaymentMessageStatus(convId,...) preserved.
  updatePaymentMessageStatusByHash(txHash: string, status: PaymentMessage['status']) {
    const needle = txHash.toLowerCase()
    setState((s) => {
      const messages: Record<string, Message[]> = {}
      for (const [convId, list] of Object.entries(s.messages)) {
        messages[convId] = (list ?? []).map((m) =>
          m.paymentTx?.txHash.toLowerCase() === needle
            ? { ...m, paymentTx: { ...m.paymentTx, status } }
            : m
        )
      }
      return { ...s, messages }
    })
  },

  // Follow
  toggleFollow(myAddress: string, targetAddress: string) {
    const me = normalizeAddress(myAddress)
    const target = normalizeAddress(targetAddress)
    if (sameAddress(me, target)) return
    setState((s) => {
      // Resolve canonical keys case-insensitively.
      const meKey =
        Object.keys(s.followMap).find((k) => sameAddress(k, me)) ??
        Object.keys(s.profiles).find((k) => sameAddress(k, me)) ??
        me
      const targetKey =
        Object.keys(s.profiles).find((k) => sameAddress(k, target)) ?? target
      const following = s.followMap[meKey] ?? s.followMap[me] ?? []
      const isFollowing = includesAddress(following, target)
      const newFollowing = isFollowing
        ? following.filter((a) => !sameAddress(a, target))
        : [...following, targetKey]
      const targetProfile = s.profiles[targetKey] ?? s.profiles[target]
      return {
        ...s,
        followMap: { ...s.followMap, [meKey]: newFollowing },
        profiles: targetProfile
          ? {
              ...s.profiles,
              [targetKey]: {
                ...targetProfile,
                followerCount: isFollowing
                  ? targetProfile.followerCount - 1
                  : targetProfile.followerCount + 1,
              },
            }
          : s.profiles,
      }
    })
  },

  /** Adds follows made on another device. Nothing is removed here: unfollowing goes through toggleFollow. */
  importFollowing(myAddress: string, list: string[]) {
    const me = normalizeAddress(myAddress)
    setState((s) => {
      const meKey = Object.keys(s.followMap).find((k) => sameAddress(k, me)) ?? Object.keys(s.profiles).find((k) => sameAddress(k, me)) ?? me
      const current = s.followMap[meKey] ?? s.followMap[me] ?? []
      const extra = list.filter((a) => !sameAddress(a, me) && !includesAddress(current, a)).map(normalizeAddress)
      if (extra.length === 0) return s
      return { ...s, followMap: { ...s.followMap, [meKey]: [...current, ...extra] } }
    })
  },

  isFollowing(myAddress: string, targetAddress: string): boolean {
    if (!myAddress || !targetAddress) return false
    const entry = Object.entries(globalState.followMap).find(([k]) =>
      sameAddress(k, myAddress),
    )
    if (!entry) return includesAddress(globalState.followMap[myAddress] ?? [], targetAddress)
    return includesAddress(entry[1], targetAddress)
  },

  // Notifications
  addNotification(notif: Omit<Notification, 'id' | 'read'>): Notification {
    const n: Notification = {
      ...notif,
      fromAddress: normalizeAddress(notif.fromAddress),
      id: generateId(),
      read: false,
    }
    setState((s) => ({ ...s, notifications: [n, ...s.notifications] }))
    return n
  },

  markNotificationsRead() {
    setState((s) => ({
      ...s,
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    }))
  },

  // ── Turso import (Next.js persistent chat) ─────────────────────────────
  // Upserts from server so a fresh device/browser hydrates the same chat
  // history. Local writes remain the source of truth for realtime UX;
  // usePersistentChat() calls these after fetching /api/*.
  importConversations(convs: Conversation[], forWallet?: string) {
    if (!Array.isArray(convs) || convs.length === 0) return
    // Results fetched for one wallet are dropped if another wallet is connected by the time they arrive.
    if (forWallet !== undefined && forWallet.toLowerCase() !== activeWallet) return
    setState((s) => {
      const byId = new Map(s.conversations.map((c) => [c.id, c]))
      for (const c of convs) {
        if (!c || typeof c.id !== 'string') continue
        // The preview is the newest of what the server says, what this device had, and the newest message it holds.
        const mine = s.messages[c.id]
        const lastMessage = newestMessage(c.lastMessage, byId.get(c.id)?.lastMessage, mine?.[mine.length - 1])
        byId.set(c.id, {
          ...c,
          lastMessage,
          participants: Array.isArray(c.participants) ? c.participants : [],
          unreadCount: typeof c.unreadCount === 'number' ? c.unreadCount : 0,
          createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
          isGroup: !!c.isGroup,
        })
      }
      return { ...s, conversations: [...byId.values()] }
    })
  },

  importMessages(conversationId: string, list: Message[], forWallet?: string) {
    if (!conversationId || !Array.isArray(list) || list.length === 0) return
    if (forWallet !== undefined && forWallet.toLowerCase() !== activeWallet) return
    setState((s) => {
      const existing = s.messages[conversationId] ?? []
      const byId = new Map(existing.map((m) => [m.id, m]))
      const now = Date.now()
      for (const m of list) {
        if (!m || typeof m.id !== 'string') continue
        // A reaction just chosen on this device wins over a refresh that started before it was saved.
        const holdUntil = reactionHold.get(m.id)
        const keepLocal = holdUntil !== undefined && holdUntil > now ? byId.get(m.id)?.reactions : undefined
        byId.set(m.id, {
          ...m,
          ...(keepLocal ? { reactions: keepLocal } : {}),
          conversationId,
          createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
          status: m.status ?? 'sent',
        })
      }
      const merged = [...byId.values()].sort((a, b) => a.createdAt - b.createdAt)
      const last = merged[merged.length - 1]
      return {
        ...s,
        messages: { ...s.messages, [conversationId]: merged },
        conversations: last
          ? s.conversations.map((c) => (c.id === conversationId ? { ...c, lastMessage: newestMessage(last, c.lastMessage) } : c))
          : s.conversations,
      }
    })
  },

  // ── Turso import for social feed (posts / comments / profiles) ────────────
  // Server wins per id; local-only ids never synced are kept; ids that were
  // synced before but are now missing server-side were deleted elsewhere.
  importPosts(posts: Post[], postedIds?: Set<string>) {
    if (!Array.isArray(posts)) return
    setState((s) => {
      const serverIds = new Set<string>()
      const merged: Post[] = []
      for (const p of posts) {
        if (!p || typeof p.id !== 'string' || serverIds.has(p.id)) continue
        serverIds.add(p.id)
        merged.push({
          ...p,
          authorAddress: typeof p.authorAddress === 'string' ? p.authorAddress : '',
          content: typeof p.content === 'string' ? p.content : '',
          createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
          likeCount: typeof p.likeCount === 'number' ? p.likeCount : 0,
          commentCount: typeof p.commentCount === 'number' ? p.commentCount : 0,
          repostCount: typeof p.repostCount === 'number' ? p.repostCount : 0,
          likes: Array.isArray(p.likes) ? p.likes : [],
          reposts: Array.isArray(p.reposts) ? p.reposts : [],
        })
      }
      for (const local of s.posts) {
        if (serverIds.has(local.id)) continue
        if (postedIds && postedIds.has(local.id)) continue // deleted elsewhere
        merged.push(local)
      }
      merged.sort((a, b) => b.createdAt - a.createdAt)
      return { ...s, posts: merged }
    })
  },

  importComments(comments: Comment[], postedIds?: Set<string>) {
    if (!Array.isArray(comments)) return
    setState((s) => {
      const serverIds = new Set<string>()
      const merged: Comment[] = []
      for (const c of comments) {
        if (!c || typeof c.id !== 'string' || serverIds.has(c.id)) continue
        serverIds.add(c.id)
        merged.push({
          ...c,
          postId: typeof c.postId === 'string' ? c.postId : '',
          authorAddress: typeof c.authorAddress === 'string' ? c.authorAddress : '',
          content: typeof c.content === 'string' ? c.content : '',
          createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
        })
      }
      for (const local of s.comments) {
        if (serverIds.has(local.id)) continue
        if (postedIds && postedIds.has(local.id)) continue // deleted elsewhere
        merged.push(local)
      }
      merged.sort((a, b) => a.createdAt - b.createdAt)
      return { ...s, comments: merged }
    })
  },

  importProfiles(profiles: UserProfile[], postedKeys?: Set<string>) {
    if (!Array.isArray(profiles)) return
    // Store keys are checksummed; hook tracking keys are lowercase — compare loosely.
    const postedLower = new Set([...(postedKeys ?? [])].map((k) => k.toLowerCase()))
    setState((s) => {
      const next: Record<string, UserProfile> = {}
      // Two server rows for one wallet (older data) are merged, keeping whatever is filled in.
      const merged = new Map<string, UserProfile>()
      for (const p of profiles) {
        if (!p || typeof p.address !== 'string') continue
        const k = normalizeAddress(p.address)
        const prev = merged.get(k)
        merged.set(k, prev ? { ...p, avatarUrl: p.avatarUrl || prev.avatarUrl, bio: p.bio || prev.bio, accent: p.accent || prev.accent, username: p.username && !p.username.includes('...') ? p.username : prev.username } : p)
      }
      for (const p of merged.values()) {
        const key = normalizeAddress(p.address)
        const saved = justSaved.get(key.toLowerCase())
        const mine = saved !== undefined && Date.now() - saved < JUST_SAVED_MS ? s.profiles[key] : undefined
        next[key] = mine ? { ...mine, followerCount: typeof p.followerCount === 'number' ? p.followerCount : mine.followerCount, followingCount: typeof p.followingCount === 'number' ? p.followingCount : mine.followingCount } : {
          address: key,
          username: typeof p.username === 'string' ? p.username : '',
          bio: typeof p.bio === 'string' ? p.bio : '',
          avatarSeed: typeof p.avatarSeed === 'string' ? p.avatarSeed : key,
          avatarUrl: typeof p.avatarUrl === 'string' ? p.avatarUrl : '',
          accent: typeof p.accent === 'string' ? p.accent : '',
          followerCount: typeof p.followerCount === 'number' ? p.followerCount : 0,
          followingCount: typeof p.followingCount === 'number' ? p.followingCount : 0,
          createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
        }
      }
      for (const [key, local] of Object.entries(s.profiles)) {
        if (next[key]) continue // server wins
        if (postedLower.has(key.toLowerCase())) continue
        next[key] = local
      }
      return { ...s, profiles: next }
    })
  },

  // ── Turso import for payment history ──────────────────────────────────────
  // Merge by txHash (case-insensitive); server wins per hash so
  // pending → confirmed transitions converge across devices.
  /** Adds records found on the chain that this browser doesn't know yet. Existing entries are never changed. */
  mergeTxRecords(records: Omit<TxRecord, 'id'>[]): number {
    if (!Array.isArray(records) || records.length === 0) return 0
    const known = new Set(globalState.txHistory.map((t) => t.txHash.toLowerCase()))
    const fresh: TxRecord[] = []
    for (const r of records) {
      const needle = r.txHash.toLowerCase()
      if (known.has(needle)) continue
      known.add(needle)
      fresh.push({
        ...r,
        fromAddress: normalizeAddress(r.fromAddress),
        toAddress: normalizeAddress(r.toAddress),
        id: generateId(),
      })
    }
    if (fresh.length === 0) return 0
    setState((s) => ({
      ...s,
      txHistory: [...s.txHistory, ...fresh].sort((a, b) => b.timestamp - a.timestamp),
    }))
    return fresh.length
  },

  /**
   * Chain records are the truth. Adds the ones this browser doesn't know yet, and corrects the
   * ones it already has (a pending send becomes confirmed, with the real block time, block and
   * amount). Memos, notes and swap/bridge summaries typed or built in the app are kept.
   */
  syncChainRecords(records: Omit<TxRecord, 'id'>[]): number {
    if (!Array.isArray(records) || records.length === 0) return 0
    let changed = 0
    setState((s) => {
      const list = [...s.txHistory]
      const index = new Map(list.map((t, i) => [t.txHash.toLowerCase(), i]))
      for (const r of records) {
        const key = r.txHash.toLowerCase()
        const i = index.get(key)
        if (i === undefined) {
          list.push({ ...r, fromAddress: normalizeAddress(r.fromAddress), toAddress: normalizeAddress(r.toAddress), id: generateId() })
          index.set(key, list.length - 1)
          changed++
          continue
        }
        const prev = list[i]
        const next: TxRecord = {
          ...prev,
          timestamp: r.timestamp,
          blockNumber: r.blockNumber ?? prev.blockNumber,
          amount: r.amount,
          symbol: r.symbol ?? prev.symbol,
          // The explorer sees every token, so its swap/bridge/other verdict beats a plain "payment" guess.
          kind: (!prev.kind || prev.kind === 'payment') && (r.kind === 'swap' || r.kind === 'bridge' || r.kind === 'other') ? r.kind : prev.kind ?? r.kind,
          note: prev.note ?? r.note,
          summary: prev.summary ?? r.summary,
          status: r.status === 'failed' ? 'failed' : 'confirmed',
        }
        const same =
          next.status === prev.status && next.timestamp === prev.timestamp && next.blockNumber === prev.blockNumber &&
          next.amount === prev.amount && next.symbol === prev.symbol && next.kind === prev.kind &&
          next.note === prev.note && next.summary === prev.summary
        if (same) continue
        list[i] = next
        changed++
      }
      if (changed === 0) return s
      list.sort((a, b) => b.timestamp - a.timestamp)
      return { ...s, txHistory: list }
    })
    return changed
  },

  importTxRecords(records: TxRecord[], postedHashes?: Set<string>) {
    if (!Array.isArray(records)) return
    const postedLower = new Set([...(postedHashes ?? [])].map((h) => h.toLowerCase()))
    setState((s) => {
      const serverHashes = new Set<string>()
      const merged: TxRecord[] = []
      for (const r of records) {
        if (!r || typeof r.txHash !== 'string') continue
        const needle = r.txHash.toLowerCase()
        if (serverHashes.has(needle)) continue
        serverHashes.add(needle)
        merged.push({
          ...r,
          timestamp: typeof r.timestamp === 'number' ? r.timestamp : Date.now(),
          status: (r.status as TxRecord['status']) ?? 'pending',
        })
      }
      for (const local of s.txHistory) {
        const needle = local.txHash.toLowerCase()
        if (serverHashes.has(needle)) continue
        if (postedLower.has(needle)) continue
        merged.push(local)
      }
      merged.sort((a, b) => b.timestamp - a.timestamp)
      return { ...s, txHistory: merged }
    })
  },
}

// ── Shared address/helpers for other views (DATA/INDEXING compat) ──────────

export function isSameAddress(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false
  return sameAddress(a, b)
}

export function filterTxHistoryForAddress(
  txHistory: TxRecord[],
  address: string | undefined | null,
): TxRecord[] {
  if (!address) return []
  return txHistory.filter(
    (t) => sameAddress(t.fromAddress, address) || sameAddress(t.toAddress, address),
  )
}

export function filterConversationsForAddress(
  conversations: Conversation[],
  address: string | undefined | null,
): Conversation[] {
  if (!address) return []
  return conversations.filter((c) =>
    (c.participants ?? []).some((p) => sameAddress(p, address))
  )
}

// Notifications lack a recipient field (only fromAddress), so best-effort:
// when a forAddress/toAddress/to field exists filter by it, otherwise keep
// (local-only store assumes all are for current user).
export function filterNotificationsForAddress(
  notifications: Notification[],
  address: string | undefined | null,
): Notification[] {
  if (!address) return []
  return notifications.filter((n) => {
    const rec =
      (n as unknown as { forAddress?: string; toAddress?: string; to?: string })
        .forAddress ??
      (n as unknown as { toAddress?: string }).toAddress ??
      (n as unknown as { to?: string }).to
    if (!rec) return true
    return sameAddress(rec, address)
  })
}

// ── React hook ─────────────────────────────────────────────────────────────

/**
 * Reads one part of the store. The screen re-renders only when that part changes, not on every change
 * anywhere in the app. The selector must return the stored object itself (like `(s) => s.posts`), not a new one.
 */
export function useStoreSelector<T>(selector: (state: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    () => selector(globalState),
    () => selector(globalState),
  )
}

export function useAppStore() {
  const [, forceUpdate] = useState(0)

  useEffect(() => {
    const update = () => forceUpdate((n) => n + 1)
    listeners.add(update)
    return () => {
      listeners.delete(update)
    }
  }, [])

  return globalState
}

/** One wallet's profile. Re-renders only when that profile changes, so pictures update the moment they are saved. */
export function useProfile(address: string | undefined): UserProfile | undefined {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    () => (address ? appStore.getProfile(address) : undefined),
    () => undefined,
  )
}

export function useTheme() {
  const state = useAppStore()
  const setTheme = useCallback((t: 'light' | 'dark') => appStore.setTheme(t), [])
  return { theme: state.theme, setTheme }
}
