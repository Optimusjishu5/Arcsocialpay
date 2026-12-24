// Keeps the floating SocialPay AI button clear of the main action buttons (Send, Confirm, Swap and so on).
// Pure geometry, so it can be tested without a browser.

export interface Box { left: number; right: number; top: number; bottom: number }

/** Words that mark a button as a main action the floating button must never cover. */
export const ACTION_LABEL = /^\s*(send|confirm|swap|bridge|pay|approve|sign|continue|review|schedule|request|split|tip|connect|cancel)\b/i

/**
 * How far (in px) the button must move up so it sits clear of every action button.
 * `fab` is measured with its current lift applied; `currentLift` is that lift. Returns 0 when nothing is in the way.
 */
export function fabLift(fab: Box, currentLift: number, targets: Box[], opts: { gap?: number; minTop?: number } = {}): number {
  const gap = opts.gap ?? 12
  const minTop = opts.minTop ?? 72
  const size = fab.bottom - fab.top
  const baseTop = fab.top + currentLift
  let lift = 0
  for (let i = 0; i < 8; i++) {
    const top = baseTop - lift
    const bottom = top + size
    const hit = targets.find((t) => t.right > fab.left - gap && t.left < fab.right + gap && t.bottom > top - gap && t.top < bottom + gap)
    if (!hit) break
    const next = baseTop - (hit.top - gap - size)
    if (next <= lift) break
    lift = next
  }
  // Never push it off the top of the screen.
  const maxLift = Math.max(0, baseTop - minTop)
  return Math.round(Math.min(lift, maxLift))
}
