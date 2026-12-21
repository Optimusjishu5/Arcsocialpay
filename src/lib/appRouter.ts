// Keeps the address bar and the open screen in step, without ever reloading the page.
// A screen change adds a history entry with the browser's own History API, so the back and forward buttons work,
// and nothing is unmounted: the wallet connection and every store stay exactly as they are.

import { buildUrl, parseRoute, type RouteState } from './appRoutes'
import type { NavView } from '../types/index'

/** The few browser parts the router uses. Tests pass a fake one. */
export interface RouterWindow {
  location: { pathname: string; search: string }
  history: { pushState: (data: unknown, unused: string, url?: string | null) => void; replaceState: (data: unknown, unused: string, url?: string | null) => void }
  addEventListener: (type: string, fn: () => void) => void
  removeEventListener: (type: string, fn: () => void) => void
}

const HOME: RouteState = { view: 'home' }
const CHANGED = 'socialpay:route'

export function createRouter(win: RouterWindow) {
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((l) => l())
  const current = () => `${win.location.pathname}${win.location.search}`

  return {
    /** A string that changes exactly when the address does (what useSyncExternalStore watches). */
    getKey: current,
    /** What the address means. An address that is not ours counts as Home until normalize() fixes the bar. */
    parseKey(key: string): RouteState {
      const q = key.indexOf('?')
      return parseRoute(q < 0 ? key : key.slice(0, q), q < 0 ? '' : key.slice(q)) ?? HOME
    },
    subscribe(cb: () => void): () => void {
      listeners.add(cb)
      if (listeners.size === 1) { win.addEventListener('popstate', notify); win.addEventListener(CHANGED, notify) }
      return () => {
        listeners.delete(cb)
        if (listeners.size === 0) { win.removeEventListener('popstate', notify); win.removeEventListener(CHANGED, notify) }
      }
    },
    /** Open a screen. The same address is not pushed twice, so a double tap does not need two Back presses. */
    navigate(view: NavView, extra?: Record<string, string>, opts: { replace?: boolean } = {}): void {
      const url = buildUrl({ view, extra })
      if (url === current()) return
      if (opts.replace) win.history.replaceState(null, '', url)
      else win.history.pushState(null, '', url)
      notify()
    },
    /**
     * Tidies the bar on arrival, without adding a history entry:
     * an unknown /app/... address goes to /app, and an old payment link (/?pay=...) becomes /app/pay?pay=...
     */
    normalize(): void {
      const { pathname, search } = win.location
      const route = parseRoute(pathname, search)
      const target = route ? buildUrl(route) : buildUrl(HOME)
      if (pathname === '/' && !(route && route.view === 'pay')) return // the landing page's own address
      if (target !== current()) { win.history.replaceState(null, '', target); notify() }
    },
  }
}
