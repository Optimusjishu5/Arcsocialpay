'use client'

import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'

/**
 * Fades and slides its children up the first time they scroll into view. `index` staggers siblings.
 * The content is fully visible until the page has loaded in the browser, so nothing is lost without
 * JavaScript. Elements already on screen stay as they are, and nothing moves for people who ask
 * their device to reduce motion.
 */
export function Reveal({ children, className, index = 0, tag = 'div' }: {
  children: ReactNode
  className?: string
  index?: number
  tag?: 'div' | 'li' | 'section'
}) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (el.getBoundingClientRect().top < window.innerHeight * 0.95) return
    el.dataset.rv = 'wait'
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        el.dataset.rv = 'in'
        io.disconnect()
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const Tag = tag as 'div'
  return (
    <Tag ref={ref as RefObject<HTMLDivElement>} className={className} style={{ '--k': index } as CSSProperties}>
      {children}
    </Tag>
  )
}
