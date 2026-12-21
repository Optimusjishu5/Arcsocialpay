// The address of every screen in the app. Pure functions: no browser access, so they are easy to test.
//
//   /app            Home                /app/messages   Messages (?c=<conversation>)
//   /app/pay        Pay                 /app/explore    Explore
//   /app/send       Pay, Send mode      /app/alerts     Notifications
//   /app/receive    Pay, Receive mode   /app/profile    Your profile (?a=<address> for someone else)
//   /app/swap       Swap                /app/analytics  Analytics
//   /app/bridge     Bridge              /app/settings   Settings
//   /app/activity   Activity
//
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

export const APP_BASE = '/app'
export { APP_SEGMENTS, segmentOf } from './appRouteNames'

const VIEW_TO_SEGMENT: Record<NavView, string> = {
  home: '',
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
}

const PAY_MODES = new Set(['send', 'batch', 'request', 'split', 'schedule', 'receive'])
const CONV_ID = /^[\w:.-]{1,128}$/

/** Reads a request-style link (?pay=0x...&amount=...) the same way payment links always were, validating each part. */
function payExtra(path: string | null, params: URLSearchParams): Record<string, string> | undefined {
  const extra: Record<string, string> = {}
  const mode = path === 'send' || path === 'receive' ? path : (params.get('mode') ?? '')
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
 * The screen for an address, or null when it is not one of ours (the app then goes back to /app).
 * '/' is only valid with a payment link (/?pay=0x...), which opens Pay as it always did.
 */
export function parseRoute(pathname: string, search = ''): RouteState | null {
  const params = new URLSearchParams(search)
  if (pathname === '/' || pathname === '') {
    const extra = params.has('pay') ? payExtra(null, params) : undefined
    return extra?.recipient ? { view: 'pay', extra } : { view: 'home' }
  }
  const seg = segmentOf(pathname)
  if (seg === null) return null
  if (seg === '') return { view: 'home' }
  const view = SEGMENT_TO_VIEW[seg]
  if (view === 'pay') return { view: 'pay', extra: payExtra(seg, params) }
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
  const seg = VIEW_TO_SEGMENT[view] ?? ''
  const q = new URLSearchParams()

  if (view === 'pay') {
    const mode = extra?.mode && PAY_MODES.has(extra.mode) ? extra.mode : undefined
    const path = mode === 'send' ? 'send' : mode === 'receive' ? 'receive' : 'pay'
    if (path === 'pay' && mode) q.set('mode', mode)
    if (extra?.recipient && isAddress(extra.recipient)) q.set('pay', extra.recipient)
    if (extra?.amount && isValidUsdcAmount(extra.amount)) q.set('amount', extra.amount)
    if (extra?.memo) q.set('memo', extra.memo.slice(0, MAX_MEMO_LENGTH))
    const ms = Number(extra?.exp)
    if (Number.isFinite(ms) && ms > 0) q.set('exp', String(Math.floor(ms / 1000)))
    if (extra?.via === 'split') q.set('via', 'split')
    const s = q.toString()
    return `${APP_BASE}/${path}${s ? `?${s}` : ''}`
  }
  if (view === 'messages' && extra?.convId && CONV_ID.test(extra.convId)) q.set('c', extra.convId)
  if (view === 'profile' && extra?.address && isAddress(extra.address)) q.set('a', extra.address)
  const s = q.toString()
  return `${APP_BASE}${seg ? `/${seg}` : ''}${s ? `?${s}` : ''}`
}

/** Two states that open the same thing (used to avoid pushing the same address twice). */
export function sameRoute(a: RouteState, b: RouteState): boolean {
  return buildUrl(a) === buildUrl(b)
}
