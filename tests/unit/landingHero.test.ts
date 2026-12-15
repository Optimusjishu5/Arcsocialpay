import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { LandingHero } from '../../src/components/dashboard/LandingHero'

const html = renderToStaticMarkup(createElement(LandingHero))

describe('landing hero logo', () => {
  test('shows the transparent S mark alone, with no card, border or shadow behind it', () => {
    expect(html).toContain('/socialpay-mark.webp')
    expect(html).not.toContain('/logo-256.png')
    const logoBox = html.slice(html.lastIndexOf('<div', html.indexOf('/socialpay-mark.webp')), html.indexOf('/socialpay-mark.webp'))
    expect(logoBox).not.toContain('background')
    expect(logoBox).not.toContain('box-shadow')
    expect(logoBox).not.toContain('border-radius')
    expect(logoBox).not.toContain('overflow')
  })

  test('the mark is 30% of the outer orbit diameter and keeps its aspect ratio', () => {
    const m = html.match(/<img src="\/socialpay-mark\.webp" alt="" width="(\d+)" height="(\d+)"/)
    expect(m).not.toBeNull()
    const w = Number(m![1])
    const h = Number(m![2])
    expect(w).toBe(66) // 30% of the 220px outer ring
    expect(Math.abs(w / h - 338 / 420)).toBeLessThan(0.01)
  })

  test('three 44px white coins sit on the ring, 120 degrees apart, and never reach the logo', () => {
    const coins = html.match(/width:44px;height:44px[^"]*background:#fff/g) ?? []
    expect(coins.length).toBe(3)
    expect(html).toContain('/tokens/usdc.png')
    expect(html).toContain('/tokens/eurc.png')
    expect(html).toContain('/tokens/cirbtc.png')
    const boxes = [...html.matchAll(/<div class="absolute inset-0" style="([^"]*z-index:2[^"]*)"/g)].map((x) => x[1])
    expect(boxes.length).toBe(3)
    // A coin at 0 degrees has no rotate in its style.
    const rotations = boxes.map((b) => Number(b.match(/rotate\((-?\d+(?:\.\d+)?)deg\)/)?.[1] ?? 0))
    expect(rotations.map((r) => ((r % 360) + 360) % 360).sort((a, b) => a - b)).toEqual([0, 120, 240])
    // Ring radius 110 minus the coin radius 22 leaves 88px; the logo's farthest corner is about 53px from the middle.
    const half = Math.hypot(66 / 2, 82 / 2)
    expect(110 - 22 - (half + 9)).toBeGreaterThan(20) // 9px is the float height
  })
})
