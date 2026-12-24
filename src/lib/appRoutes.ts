// The address of every screen in the app. Pure functions: no browser access, so they are easy to test.
//
//   /home       Home                /messages   Messages (?c=<conversation>)
//   /pay        Pay (?mode=send|receive|request|split|batch|schedule)
//   /swap       Swap                /explore    Explore
//   /bridge     Bridge              /alerts     Notifications
//   /activity   Activity            /profile    Your profile (?a=<address> for someone else)
//   /analytics  Analytics           /settings   Settings
//   /ai         SocialPay AI
//
// "/" is the landing page. The old /app/... addresses are redirected by the server (see next.config.mjs).
// Everything a screen needs is in the address itself, so a refresh or a shared link opens the same thing.

import { isAddress } from 'viem'
import type { NavView } from '../types/index'
import { SEGMENT_TO_VIEW, segmentOf } from './appRouteNames'
import { MAX_MEMO_LENGTH } from '../utils/payRequests'
import { isValidUsdcAmount } from '../utils/format'

export interface RouteState {
  view: NavView
  extra?: Record<string, string>
}

export { APP_SEGMENTS, segmentOf } from './appRouteNames'

const VIEW_TO_SEGMENT: Record<NavView, string> = {
  home: 'home',
  pay: 'pay',
  swap: 'swap',
  bridge: 'bridge',
  activity: 'activity',
  messages: 'messages',
  explore: 'explore',
  notifications: 'alerts',
  profile: 'profile',
  analytics: 'analytics',
  settings: 'settings',
  ai: 'ai',
}

const PAY_MODES = new Set(['send', 'batch', 'request', 'split', 'schedule', 'receive'])
const CONV_ID = /^[\w:.-]{1,128}$/

/** Reads a request-style link (?pay=0x...&amount=...) the same way payment links always were, validating each part. */
function payExtra(params: URLSearchParams): Record<string, string> | undefined {
  const extra: Record<string, string> = {}
  const mode = params.get('mode') ?? ''
  if (PAY_MODES.has(mode)) extra.mode = mode
  const recipient = (params.get('pay') ?? '').trim()
  if (recipient && isAddress(recipient)) {
    extra.recipient = recipient
    if (!extra.mode) extra.mode = 'send'
  }
  const amount = (params.get('amount') ?? '').trim()
  if (amount && isValidUsdcAmount(amount)) extra.amount = amount
  const memo = (params.get('memo') ?? '').trim().slice(0, MAX_MEMO_LENGTH)
  if (memo) extra.memo = memo
  const exp = Number(params.get('exp') ?? '')
  if (Number.isSafeInteger(exp) && exp > 0) extra.exp = String(exp * 1000)
  if (params.get('via') === 'split') extra.via = 'split'
  return Object.keys(extra).length ? extra : undefined
}

/**
 * The screen for an address, or null when it is not one of ours.
 * '/' is only valid with a payment link (/?pay=0x...), which opens Pay as it always did; it is otherwise the landing page.
 */
export function parseRoute(pathname: string, search = ''): RouteState | null {
  const params = new URLSearchParams(search)
  if (pathname === '/' || pathname === '') {
    const extra = params.has('pay') ? payExtra(params) : undefined
    return extra?.recipient ? { view: 'pay', extra } : null
  }
  const seg = segmentOf(pathname)
  if (seg === null) return null
  const view = SEGMENT_TO_VIEW[seg]
  if (view === 'pay') return { view: 'pay', extra: payExtra(params) }
  if (view === 'messages') {
    const c = params.get('c') ?? ''
    return CONV_ID.test(c) ? { view, extra: { convId: c } } : { view }
  }
  if (view === 'profile') {
    const a = (params.get('a') ?? '').trim()
    return a && isAddress(a) ? { view, extra: { address: a } } : { view }
  }
  return { view }
}

/** The address for a screen, with what it needs in the query. The reverse of parseRoute. */
export function buildUrl(state: RouteState): string {
  const { view, extra } = state
  const seg = VIEW_TO_SEGMENT[view] ?? 'home'
  const q = new URLSearchParams()

  if (view === 'pay') {
    const mode = extra?.mode && PAY_MODES.has(extra.mode) ? extra.mode : undefined
    if (mode) q.set('mode', mode)
    if (extra?.recipient && isAddress(extra.recipient)) q.set('pay', extra.recipient)
    if (extra?.amount && isValidUsdcAmount(extra.amount)) q.set('amount', extra.amount)
    if (extra?.memo) q.set('memo', extra.memo.slice(0, MAX_MEMO_LENGTH))
    const ms = Number(extra?.exp)
    if (Number.isFinite(ms) && ms > 0) q.set('exp', String(Math.floor(ms / 1000)))
    if (extra?.via === 'split') q.set('via', 'split')
  } else if (view === 'messages' && extra?.convId && CONV_ID.test(extra.convId)) {
    q.set('c', extra.convId)
  } else if (view === 'profile' && extra?.address && isAddress(extra.address)) {
    q.set('a', extra.address)
  }
  const s = q.toString()
  return `/${seg}${s ? `?${s}` : ''}`
}

/** Two states that open the same thing (used to avoid pushing the same address twice). */
export function sameRoute(a: RouteState, b: RouteState): boolean {
  return buildUrl(a) === buildUrl(b)
}
