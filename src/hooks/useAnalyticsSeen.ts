'use client'
import { useEffect } from 'react'
import { authedFetch, readSession, useChatAuthState } from '../lib/chatSession'

/** Once a day per device, tells the server a signed-in wallet opened SocialPay (counted on the Analytics page). */
export function useAnalyticsSeen(address: string | undefined) {
  const state = useChatAuthState()
  useEffect(() => {
    if (!address || state !== 'ready') return
    const session = readSession(address)
    if (!session) return
    const key = `socialpay:analytics-seen:${address.toLowerCase()}`
    const today = new Date().toISOString().slice(0, 10)
    try { if (localStorage.getItem(key) === today) return } catch { return }
    void authedFetch(session, '/api/analytics/seen', { method: 'POST' })
      .then((r) => { if (r.ok) { try { localStorage.setItem(key, today) } catch { /* private mode */ } } })
      .catch(() => undefined)
  }, [address, state])
}
