'use client'

// ── Turso-backed persistent social feed (Next.js App Router) ─────────────────
// Same pattern as usePersistentChat: local appStore stays the realtime source
// of truth; this hook adds server persistence on top when Turso is configured:
//
//  1. On wallet connect: GET /api/posts + /api/comments + /api/profiles → import
//  2. Write-through (2s interval), signed in with the wallet session. Only YOUR OWN posts, comments and
//     profile are sent, and the server takes the author from the session. A like or repost is its own
//     small request (/api/posts/react), and the server works out every count.
//     An item only counts as saved once the server acknowledged it, so a fresh post
//     is never treated as "deleted elsewhere" by a poll that started before it landed.
//  3. Incoming: re-GET all three every 4s so other users' activity appears
//     without a manual refresh (post deletes propagate the same way)
//  4. When Turso is NOT configured: silently no-op, localStorage path unchanged
//
// Mount once globally (App.tsx) — not per view — to avoid duplicate sync loops.

import { useEffect, useRef } from 'react'
import { appStore } from '@/store/appStore'
import type { Post, Comment, UserProfile } from '@/types/index'
import { reconcileWithServer } from '@/utils/socialSync'
import { SOCIAL_SYNCED_EVENT } from './useActivityNotices'
import { startPoller } from '../lib/poller'
import { authedFetch, getChatAuthState, readSession, retrySignIn, type ChatSession } from '../lib/chatSession'

/** A string field from untrusted JSON, or the fallback when it is not a string. */
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)

async function safeJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>
  } catch {
    return {}
  }
}

function toPost(raw: unknown): Post | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  if (typeof p.id !== 'string') return null
  return {
    id: p.id,
    authorAddress: str(p.authorAddress),
    content: str(p.content),
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
    editedAt: typeof p.editedAt === 'number' ? p.editedAt : undefined,
    likeCount: typeof p.likeCount === 'number' ? p.likeCount : 0,
    commentCount: typeof p.commentCount === 'number' ? p.commentCount : 0,
    repostCount: typeof p.repostCount === 'number' ? p.repostCount : 0,
    repostOf: typeof p.repostOf === 'string' ? p.repostOf : undefined,
    likes: Array.isArray(p.likes) ? (p.likes as string[]) : [],
    reposts: Array.isArray(p.reposts) ? (p.reposts as string[]) : [],
  }
}

function toComment(raw: unknown): Comment | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  if (typeof c.id !== 'string') return null
  return {
    id: c.id,
    postId: str(c.postId),
    authorAddress: str(c.authorAddress),
    content: str(c.content),
    createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
  }
}

function toProfile(raw: unknown): UserProfile | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  if (typeof p.address !== 'string') return null
  return {
    address: p.address,
    username: str(p.username),
    bio: str(p.bio),
    avatarSeed: str(p.avatarSeed, p.address),
    avatarUrl: typeof p.avatarUrl === 'string' ? p.avatarUrl : '',
    accent: typeof p.accent === 'string' ? p.accent : '',
    followerCount: typeof p.followerCount === 'number' ? p.followerCount : 0,
    followingCount: typeof p.followingCount === 'number' ? p.followingCount : 0,
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
  }
}

const lower = (a: string | undefined) => (a ?? '').toLowerCase()
const hasWallet = (list: string[] | undefined, me: string) => !!list?.some((a) => lower(a) === me)

/** What happened to one request: saved, worth trying again later, signed out, or refused for good. */
type Outcome = 'ok' | 'retry' | 'auth' | 'drop' | 'off'

const POST_LIMIT = 200
const COMMENT_LIMIT = 500
const PROFILE_LIMIT = 500

export function usePersistentSocial(address: string | undefined) {
  const hydratedFor = useRef<string | null>(null)
  // Last version the server has of each post/profile (JSON). Posts and profiles are
  // mutable (likes, edits, renames), so re-POST only when the payload changed.
  const sentPosts = useRef<Map<string, string>>(new Map())
  const sentProfiles = useRef<Map<string, string>>(new Map())
  const sentComments = useRef<Set<string>>(new Set())
  // When the server acknowledged each item (ms), used to tell "not saved yet" from "deleted elsewhere".
  const postAckAt = useRef<Map<string, number>>(new Map())
  const commentAckAt = useRef<Map<string, number>>(new Map())
  const serverOff = useRef(false)
  const syncing = useRef(false)
  // What the server has for this wallet: the text of each post, the wallet's own likes and reposts, and the posts it wrote.
  const sentContent = useRef<Map<string, string>>(new Map())
  const sentReact = useRef<Map<string, { like: boolean; repost: boolean }>>(new Map())
  const mineIds = useRef<Set<string>>(new Set())
  const meRef = useRef('')
  const lastPrompt = useRef(0)
  const slowUntil = useRef(0)

  /** Merges one server snapshot into the app. Shared by the first load and the poll. */
  const applySnapshot = useRef((postJson: Record<string, unknown>, commentJson: Record<string, unknown>, profileJson: Record<string, unknown>, startedAt: number) => {
    const serverPosts = Array.isArray(postJson.posts)
      ? (postJson.posts as unknown[]).map(toPost).filter((p): p is Post => !!p)
      : []
    const serverComments = Array.isArray(commentJson.comments)
      ? (commentJson.comments as unknown[]).map(toComment).filter((c): c is Comment => !!c)
      : []
    const profiles = Array.isArray(profileJson.profiles)
      ? (profileJson.profiles as unknown[]).map(toProfile).filter((p): p is UserProfile => !!p)
      : []
    const state = appStore.getState()

    const posts = reconcileWithServer({
      server: serverPosts, local: state.posts, confirmedAt: postAckAt.current, startedAt,
      limit: POST_LIMIT, snapshots: sentPosts.current,
    })
    for (const id of posts.gone) { sentPosts.current.delete(id); postAckAt.current.delete(id) }
    appStore.importPosts(posts.items, posts.gone)
    const me = meRef.current
    for (const sp of serverPosts) {
      sentContent.current.set(sp.id, sp.content)
      sentReact.current.set(sp.id, { like: hasWallet(sp.likes, me), repost: hasWallet(sp.reposts, me) })
      if (lower(sp.authorAddress) === me) mineIds.current.add(sp.id)
      // Keep the snapshot of a post with unsent local changes, so those changes still get sent.
      const kept = posts.items.find((p) => p.id === sp.id)
      if (kept === sp || !sentPosts.current.has(sp.id)) sentPosts.current.set(sp.id, JSON.stringify(sp))
      postAckAt.current.set(sp.id, Math.max(postAckAt.current.get(sp.id) ?? 0, startedAt))
    }

    const comments = reconcileWithServer({
      server: serverComments, local: state.comments, confirmedAt: commentAckAt.current, startedAt, limit: COMMENT_LIMIT,
    })
    for (const id of comments.gone) { sentComments.current.delete(id); commentAckAt.current.delete(id) }
    appStore.importComments(comments.items, comments.gone)
    for (const c of serverComments) {
      sentComments.current.add(c.id)
      commentAckAt.current.set(c.id, Math.max(commentAckAt.current.get(c.id) ?? 0, startedAt))
    }

    const profileKeys = new Set(sentProfiles.current.keys())
    appStore.importProfiles(profiles, profileKeys)
    for (const p of profiles) {
      const key = p.address.toLowerCase()
      sentProfiles.current.set(key, JSON.stringify({ ...p, address: key }))
    }
  })

  /** Fetches everything and merges it. Returns false when the server is not set up or unreachable. */
  const pull = useRef(async (): Promise<boolean> => {
    const startedAt = Date.now()
    const [postRes, commentRes, profileRes] = await Promise.all([
      fetch(`/api/posts?limit=${POST_LIMIT}`),
      fetch(`/api/comments?limit=${COMMENT_LIMIT}`),
      fetch(`/api/profiles?limit=${PROFILE_LIMIT}`),
    ])
    if (!postRes.ok || !commentRes.ok || !profileRes.ok) return false
    const [postJson, commentJson, profileJson] = await Promise.all([safeJson(postRes), safeJson(commentRes), safeJson(profileRes)])
    if (postJson.configured === false || commentJson.configured === false || profileJson.configured === false) {
      serverOff.current = true // Turso not set: keep everything local-only
      return false
    }
    applySnapshot.current(postJson, commentJson, profileJson, startedAt)
    window.dispatchEvent(new Event(SOCIAL_SYNCED_EVENT))
    return true
  })

  // 1) Hydrate from Turso on connect
  useEffect(() => {
    if (!address) return
    if (hydratedFor.current === address.toLowerCase()) return
    hydratedFor.current = address.toLowerCase()
    void pull.current().catch(() => {
      // offline / server down: the local store remains usable
    })
  }, [address])

  // 2) Write-through: send this wallet's own new or changed posts, comments and profile, and its likes and reposts
  useEffect(() => {
    if (!address) return
    const me = address.toLowerCase()
    meRef.current = me

    /** Asks the wallet to sign in (once in a while, and never again after it was declined). */
    const promptSignIn = () => {
      const st = getChatAuthState()
      if (st !== 'idle' && st !== 'ready') return
      if (Date.now() - lastPrompt.current < 120_000) return
      lastPrompt.current = Date.now()
      retrySignIn()
    }

    /** Sends one request with the session. A 404 with a JSON body means "not found"; any other 404 means no server routes. */
    async function call(session: ChatSession | null, method: string, url: string, body?: unknown): Promise<Outcome> {
      if (!session) return 'auth'
      try {
        const res = await authedFetch(session, url, {
          method,
          headers: body === undefined ? undefined : { 'content-type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
        if (res.ok) return 'ok'
        if (res.status === 401) return 'auth'
        const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
        // 503: no database set up. A 404 that is not ours: a static host with no server routes. Stay local-only.
        if (res.status === 503 || (res.status === 404 && !isJson)) { serverOff.current = true; return 'off' }
        if (res.status === 429 || res.status >= 500) return 'retry'
        return 'drop' // refused for good (not found, not yours, not valid): do not keep asking
      } catch {
        return 'retry'
      }
    }

    const sync = () => {
      if (serverOff.current || syncing.current || Date.now() < slowUntil.current) return
      syncing.current = true
      void (async () => {
        const session = readSession(address)
        /** True when the run must stop (signed out, server off, or asked to slow down). */
        const stop = (o: Outcome): boolean => {
          if (o === 'auth') { promptSignIn(); return true }
          if (o === 'retry') slowUntil.current = Date.now() + 15_000 // too many requests or the server is busy: wait a little
          return o === 'off' || o === 'retry'
        }
        try {
          const state = appStore.getState()

          // Your own profile only. Other people's profiles are read-only here.
          for (const profile of Object.values(state.profiles).slice(0, PROFILE_LIMIT)) {
            const key = profile.address.toLowerCase()
            if (key !== me) continue
            const snap = JSON.stringify({ ...profile, address: key })
            if (sentProfiles.current.get(key) === snap) continue
            const o = await call(session, 'POST', '/api/profiles', { address: me, username: profile.username, bio: profile.bio, avatarSeed: profile.avatarSeed, createdAt: profile.createdAt })
            if (stop(o)) return
            sentProfiles.current.set(key, snap)
          }

          // Posts: the text of your own, then your likes and reposts (on anyone's post).
          const liveIds = new Set(state.posts.map((p) => p.id))
          for (const post of state.posts) {
            const snap = JSON.stringify(post)
            if (sentPosts.current.get(post.id) === snap) continue
            const mine = lower(post.authorAddress) === me
            if (mine && sentContent.current.get(post.id) !== post.content) {
              const o = await call(session, 'POST', '/api/posts', { id: post.id, content: post.content, createdAt: post.createdAt, repostOf: post.repostOf })
              if (stop(o)) return
              if (o === 'ok') mineIds.current.add(post.id)
              sentContent.current.set(post.id, post.content)
            }
            // A post this wallet does not know on the server yet (and did not write) cannot be reacted to.
            const known = sentContent.current.has(post.id)
            const want = { like: hasWallet(post.likes, me), repost: hasWallet(post.reposts, me) }
            const have = sentReact.current.get(post.id) ?? { like: false, repost: false }
            for (const kind of ['like', 'repost'] as const) {
              if (!known || want[kind] === have[kind]) continue
              const o = await call(session, 'POST', '/api/posts/react', { postId: post.id, kind, on: want[kind] })
              if (stop(o)) return
              have[kind] = want[kind]
              sentReact.current.set(post.id, { ...have })
            }
            sentPosts.current.set(post.id, snap)
            postAckAt.current.set(post.id, Date.now())
          }

          // Deleting your own posts. Posts that someone else wrote are never deleted from here.
          for (const id of [...sentPosts.current.keys()]) {
            if (liveIds.has(id)) continue
            if (mineIds.current.has(id)) {
              const o = await call(session, 'DELETE', `/api/posts?id=${encodeURIComponent(id)}`)
              if (stop(o)) return
            }
            mineIds.current.delete(id)
            sentContent.current.delete(id)
            sentReact.current.delete(id)
            sentPosts.current.delete(id)
            postAckAt.current.delete(id)
          }

          // Comments are immutable here: send your own once. Other people's come from the server.
          for (const comment of state.comments) {
            if (sentComments.current.has(comment.id)) continue
            if (lower(comment.authorAddress) === me) {
              const o = await call(session, 'POST', '/api/comments', { id: comment.id, postId: comment.postId, content: comment.content, createdAt: comment.createdAt })
              if (stop(o)) return
              commentAckAt.current.set(comment.id, Date.now())
            }
            sentComments.current.add(comment.id)
          }
        } catch {
          // best-effort only
        } finally {
          syncing.current = false
        }
      })()
    }

    return startPoller(sync, { baseMs: 2000, idleFactor: 1, runOnHide: true })
  }, [address])

  // 3) Incoming: poll so other users' posts/comments/profiles appear live
  useEffect(() => {
    if (!address) return
    let inFlight = false

    const tick = () => {
      if (serverOff.current || inFlight) return
      inFlight = true
      void pull.current()
        .catch(() => {
          // offline / server down: retry on next tick
        })
        .finally(() => {
          inFlight = false
        })
    }

    tick()
    return startPoller(tick, { baseMs: 4000 })
  }, [address])
}
