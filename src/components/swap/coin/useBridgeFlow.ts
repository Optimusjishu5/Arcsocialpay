'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { FlowPhase } from './useSwapFlow'

const RAIN_MS = 2400

/**
 * Coin screens around a bridge transfer that the bridge screen already runs.
 * `active` is true while the real transfer is in progress (signing, sending,
 * waiting for the other network). `successKey` is the finished transfer's
 * transaction hash and is empty until the transfer is delivered. The screens
 * celebrate only when that hash is new; any other end just closes them.
 */
export function useBridgeFlow<T>(active: boolean, successKey: string, capture: () => T) {
  const [phase, setPhase] = useState<FlowPhase>('closed')
  const [frozen, setFrozen] = useState<T | null>(null)
  const startKey = useRef('')
  const wasActive = useRef(false)
  const captureRef = useRef(capture)
  captureRef.current = capture
  const keyRef = useRef(successKey)
  keyRef.current = successKey

  // A transfer starts: show the spinning coin with what is really happening.
  useEffect(() => {
    if (active && !wasActive.current) {
      startKey.current = keyRef.current
      setFrozen(captureRef.current())
      setPhase('swapping')
    }
    wasActive.current = active
  }, [active])

  // It ended: delivered (new hash) means rain and complete; anything else closes the screens.
  useEffect(() => {
    if (phase !== 'swapping') return
    if (successKey && successKey !== startKey.current) setPhase('rain')
    else if (!active) setPhase('closed')
  }, [phase, active, successKey])

  useEffect(() => {
    if (phase !== 'rain') return
    const t = setTimeout(() => setPhase('complete'), RAIN_MS)
    return () => clearTimeout(t)
  }, [phase])

  const close = useCallback(() => { setPhase('closed'); setFrozen(null) }, [])
  return { phase, frozen, close }
}
