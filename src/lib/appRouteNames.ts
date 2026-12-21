// The words that follow /app. Kept free of imports (apart from a type), so the server page can use it without
// pulling any browser code in.

import type { NavView } from '../types/index'

export const SEGMENT_TO_VIEW: Record<string, NavView> = {
  pay: 'pay',
  send: 'pay',
  receive: 'pay',
  swap: 'swap',
  bridge: 'bridge',
  activity: 'activity',
  messages: 'messages',
  explore: 'explore',
  alerts: 'notifications',
  profile: 'profile',
  analytics: 'analytics',
  settings: 'settings',
}

/** The segments that open a screen, for the server's list of known addresses. */
export const APP_SEGMENTS: readonly string[] = Object.keys(SEGMENT_TO_VIEW)

/** '/app/swap/' and '/APP/Swap' are the same address. Anything that is not /app or /app/<one known word> is unknown (null). */
export function segmentOf(pathname: string): string | null {
  const parts = pathname.toLowerCase().split('/').filter(Boolean)
  if (parts[0] !== 'app') return null
  if (parts.length === 1) return ''
  if (parts.length === 2 && parts[1] in SEGMENT_TO_VIEW) return parts[1]
  return null
}
