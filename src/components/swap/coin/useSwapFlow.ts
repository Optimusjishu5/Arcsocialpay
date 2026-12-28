'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type FlowPhase = 'closed' | 'review' | 'swapping' | 'rain' | 'complete'
const RAIN_MS = 2400

/**
 * Where the screens go once the swap call has finished. It celebrates only when the
 * transaction hash is new; any other end (failed, refused, price moved) closes the screens.
 */
export function phaseAfterSettle(successKey: string, startKey: string): FlowPhase {
  return successKey && successKey !== startKey ? 'rain' : 'closed'
}

/**
 * Drives the review, swapping, rain and complete screens around a swap that is
 * already handled elsewhere. It never decides whether a swap worked: it waits
 * for `run` to finish and only celebrates when `successKey` (the finished
 * transaction hash) is new. A swap that fails or is refused just closes the
 * screens, so the form and its error message show again.
 */
export function useSwapFlow<T>(run: () => Promise<void>, successKey: string, capture: () => T) {
  const [phase, setPhase] = useState<FlowPhase>('closed')
  /** What the screens show once the swap starts: the form clears its amounts when the swap finishes. */
  const [frozen, setFrozen] = useState<T | null>(null)
  const [settled, setSettled] = useState(false)
  const startKey = useRef('')
  const runRef = useRef(run)
  runRef.current = run
  const captureRef = useRef(capture)
  captureRef.current = capture

  const open = useCallback(() => { setFrozen(null); setPhase('review') }, [])
  const close = useCallback(() => { setFrozen(null); setPhase('closed') }, [])
  const confirm = useCallback(() => {
    startKey.current = successKey
    setFrozen(captureRef.current())
    setSettled(false)
    setPhase('swapping')
    void runRef.current().catch(() => undefined).finally(() => setSettled(true))
  }, [successKey])

  useEffect(() => {
    if (phase !== 'swapping' || !settled) return
    setPhase(phaseAfterSettle(successKey, startKey.current))
  }, [phase, settled, successKey])

  useEffect(() => {
    if (phase !== 'rain') return
    const t = setTimeout(() => setPhase('complete'), RAIN_MS)
    return () => clearTimeout(t)
  }, [phase])

  return { phase, open, confirm, close, frozen }
}
