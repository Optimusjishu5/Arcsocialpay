'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Hero wrapper that publishes how far the page has scrolled past the hero as the CSS variable --lp-y.
 * Layers inside (.lp-layer) multiply it by their own --lp-speed, so the art drifts at different rates.
 * Nothing runs for people who ask their device to reduce motion: the variable simply stays at 0.
 */
export function HeroParallax({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const update = () => {
      frame = 0
      const rect = el.getBoundingClientRect()
      if (rect.bottom < 0) return
      el.style.setProperty('--lp-y', String(Math.max(0, Math.min(-rect.top, rect.height))))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return <section ref={ref} className={className}>{children}</section>
}
