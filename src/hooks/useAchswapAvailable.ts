'use client'

// Whether AchSwap prices are set up on this server. The swap screen only shows the route when they are.

import { useEffect, useState } from 'react'

let known: boolean | null = null
let inflight: Promise<boolean | null> | null = null

/** One shared request for every screen. Only a positive answer is remembered; a "no" or a failure is tried again next time. */
export function loadAchswapAvailability(fetchImpl: typeof fetch = fetch): Promise<boolean | null> {
  if (known === true) return Promise.resolve(true)
  inflight ??= fetchImpl('/api/achswap')
    .then((r) => (r.ok ? r.json() : { configured: false }))
    .then((j: { configured?: boolean }) => {
      const ok = !!j.configured
      if (ok) known = true
      return ok
    })
    .catch(() => null)
    .finally(() => { inflight = null })
  return inflight
}

export function resetAchswapAvailability(): void { known = null; inflight = null }

export function useAchswapAvailable(): boolean {
  const [ok, setOk] = useState<boolean>(known === true)
  useEffect(() => {
    let alive = true
    // Every mounted copy waits for the shared answer, so a copy that mounts while the request is
    // already running still gets the result (the old version only updated the first copy).
    void loadAchswapAvailability().then((v) => { if (alive && v) setOk(true) })
    return () => { alive = false }
  }, [])
  return ok
}
