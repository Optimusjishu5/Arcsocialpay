'use client'

import dynamic from 'next/dynamic'
import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { AppLoading } from './AppLoading'

// Wallet, theme and chat state live in the browser (localStorage), so the app is drawn there only.
// Rendering it on the server too made the first browser render differ from the server HTML
// (for example a saved light theme against the default dark one) and triggered hydration errors.
const loadRoot = () => import('./root')
const Root = dynamic(loadRoot, { ssr: false, loading: () => <AppLoading /> })

/** Payment request links look like /?pay=0x...; they keep opening the app, as before. */
function isPayLink(): boolean {
  try {
    return new URLSearchParams(window.location.search).has('pay')
  } catch {
    return false
  }
}

// The address bar is read once; nothing here changes it while the page is open.
function subscribeNever() {
  return () => {}
}

/**
 * Shows the landing page (drawn on the server, so it ships almost no JavaScript) or, for a payment
 * link, the app. Once the landing page is up, the app is fetched quietly so "Launch App" opens at once.
 * Skipped on data-saver connections.
 */
export function AppGate({ children }: { children: ReactNode }) {
  const openApp = useSyncExternalStore(subscribeNever, isPayLink, () => false)

  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (conn?.saveData) return
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
    const run = () => { void loadRoot().catch(() => {}) }
    const id = idle ? idle(run, { timeout: 4000 }) : window.setTimeout(run, 2500)
    return () => { if (!idle) window.clearTimeout(id) }
  }, [])

  return openApp ? <Root /> : <>{children}</>
}
