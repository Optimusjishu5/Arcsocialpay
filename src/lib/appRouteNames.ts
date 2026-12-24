// The words that name a screen. Kept free of imports (apart from a type), so the server can use it without
// pulling any browser code in.

import type { NavView } from '../types/index'

export const SEGMENT_TO_VIEW: Record<string, NavView> = {
  home: 'home',
  pay: 'pay',
  swap: 'swap',
  bridge: 'bridge',
  activity: 'activity',
  messages: 'messages',
  explore: 'explore',
  alerts: 'notifications',
  profile: 'profile',
  analytics: 'analytics',
  settings: 'settings',
  ai: 'ai',
}

/** The words that open a screen, for the server's list of known addresses. */
export const APP_SEGMENTS: readonly string[] = Object.keys(SEGMENT_TO_VIEW)

/** '/swap/' and '/Swap' are the same address. Anything that is not exactly /<one known word> is unknown (null). */
export function segmentOf(pathname: string): string | null {
  const parts = pathname.toLowerCase().split('/').filter(Boolean)
  if (parts.length === 1 && parts[0] in SEGMENT_TO_VIEW) return parts[0]
  return null
}
