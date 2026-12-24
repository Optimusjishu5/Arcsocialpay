'use client'

// Moves the floating button up (never over) any main action button on the current screen.
// It only sets one CSS variable on the button, so React does not re-render while you scroll.

import { useEffect, type RefObject } from 'react'
import { ACTION_LABEL, fabLift, type Box } from '../lib/ai/fabPlacement'

function actionBoxes(fab: HTMLElement): Box[] {
  const vh = window.innerHeight
  const out: Box[] = []
  document.querySelectorAll<HTMLElement>('main button, main [role="button"], main [data-fab-avoid]').forEach((el) => {
    if (fab.contains(el)) return
    const marked = el.hasAttribute('data-fab-avoid')
    const isAction = marked || (el as HTMLButtonElement).type === 'submit' || ACTION_LABEL.test(el.textContent ?? '')
    if (!isAction) return
    const r = el.getBoundingClientRect()
    if (r.width < 40 || r.height < 28 || r.bottom <= 0 || r.top >= vh) return
    out.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom })
  })
  return out
}

export function useFabAvoidance(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const fab = ref.current
    if (!fab || !active) return
    let frame = 0

    const update = () => {
      frame = 0
      const current = parseFloat(fab.style.getPropertyValue('--ai-fab-lift')) || 0
      const r = fab.getBoundingClientRect()
      const next = fabLift({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }, current, actionBoxes(fab))
      if (next !== current) fab.style.setProperty('--ai-fab-lift', `${next}px`)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }

    schedule()
    window.addEventListener('scroll', schedule, { capture: true, passive: true })
    window.addEventListener('resize', schedule)
    const mo = new MutationObserver(schedule)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, { capture: true })
      window.removeEventListener('resize', schedule)
      mo.disconnect()
    }
  }, [ref, active])
}
