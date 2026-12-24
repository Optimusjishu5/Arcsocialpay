// The floating SocialPay AI button: robot icon geometry, label, motion rules and never covering action buttons.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { RobotIcon } from '../../src/components/ai/RobotIcon'
import { ACTION_LABEL, fabLift, type Box } from '../../src/lib/ai/fabPlacement'

const css = readFileSync(new URL('../../app/globals.css', import.meta.url), 'utf8')
const fabCss = css.slice(css.indexOf('SocialPay AI floating button'))

describe('robot icon', () => {
  const html = renderToStaticMarkup(createElement(RobotIcon, { size: 40, animated: true }))
  test('keeps the supplied design: antenna, rounded head, two ears, two pill eyes', () => {
    expect(html).toContain('viewBox="162 161 700 700"')
    expect(html).toContain('x1="511.5" y1="321.5" x2="511.5" y2="421"')
    expect(html).toContain('x="309" y="421" width="406" height="280" rx="50"')
    expect(html.match(/x="237" y="527" width="43" height="94" rx="21.5"/g)?.length).toBe(1)
    expect(html.match(/x="744" y="527" width="43" height="94" rx="21.5"/g)?.length).toBe(1)
    expect(html).toContain('x="414" y="527" width="43" height="70" rx="21.5"')
    expect(html).toContain('x="566" y="527" width="43" height="70" rx="21.5"')
  })
  test('only the two eyes carry the blink class, and only when animated', () => {
    expect(html.match(/class="ai-eye"/g)?.length).toBe(2)
    const still = renderToStaticMarkup(createElement(RobotIcon, { size: 26 }))
    expect(still).not.toContain('ai-eye')
  })
  test('is decorative: hidden from screen readers', () => {
    expect(html).toContain('aria-hidden="true"')
  })
})

describe('floating button', () => {
  // Read as text: importing the component would load the wallet kit into the shared test process.
  const src = readFileSync(new URL('../../src/components/ai/AiFab.tsx', import.meta.url), 'utf8')
  test('is a labelled button with the robot, not the sparkle', () => {
    expect(src).toContain('aria-label="Open SocialPay AI"')
    expect(src).toContain('<RobotIcon size={40} animated />')
    expect(src).not.toContain('Sparkles')
  })
  test('is 56px round with a white fill and a thin blue-to-violet gradient border', () => {
    expect(fabCss).toMatch(/\.ai-fab \{[^}]*width: 56px; height: 56px/)
    expect(fabCss).toContain('border: 2px solid transparent')
    expect(fabCss).toContain('linear-gradient(#ffffff, #ffffff) padding-box')
    expect(fabCss).toMatch(/linear-gradient\(135deg, #3b82f6[^)]*#7c3aed/)
  })
  test('sits above the bottom navigation on phones', () => {
    expect(fabCss).toContain('bottom: calc(var(--bottomnav-h) + 12px)')
  })
  test('floats 3px, blinks every 5 seconds and pulses twice on the first visit', () => {
    expect(fabCss).toContain('translateY(-3px)')
    expect(fabCss).toMatch(/\.ai-eye \{[^}]*animation: ai-blink 5s/)
    expect(fabCss).toMatch(/ai-fab-pulse 1\.3s ease-out 0\.5s 2;/)
  })
  test('all motion is switched off for reduced motion', () => {
    const block = fabCss.slice(fabCss.indexOf('prefers-reduced-motion'))
    expect(block).toContain('transition: none')
    expect(block).toMatch(/\.ai-fab-body[^{]*\.ai-eye \{ animation: none/)
  })
  test('uses no animation library: CSS only', () => {
    expect(src).not.toContain('framer-motion')
  })
})

describe('never covers an action button', () => {
  const fab: Box = { left: 300, right: 356, top: 700, bottom: 756 }
  const box = (left: number, top: number, w = 340, h = 48): Box => ({ left, right: left + w, top, bottom: top + h })

  test('nothing in the way means no lift', () => {
    expect(fabLift(fab, 0, [])).toBe(0)
    expect(fabLift(fab, 0, [box(16, 400)])).toBe(0)
    expect(fabLift(fab, 0, [box(16, 780, 200)])).toBe(0)
  })
  test('a full-width Send button at the bottom lifts the button clear above it', () => {
    const send = box(16, 690)
    const lift = fabLift(fab, 0, [send])
    expect(lift).toBeGreaterThan(0)
    const top = fab.top - lift
    expect(top + 56 + 12).toBeLessThanOrEqual(send.top)
  })
  test('stacked buttons are all cleared', () => {
    const buttons = [box(16, 690), box(16, 600)]
    const lift = fabLift(fab, 0, buttons)
    const top = fab.top - lift
    for (const b of buttons) expect(top + 56 <= b.top || top >= b.bottom).toBe(true)
  })
  test('the answer is the same whether or not the button is already lifted', () => {
    const send = box(16, 690)
    const l1 = fabLift(fab, 0, [send])
    const lifted: Box = { ...fab, top: fab.top - l1, bottom: fab.bottom - l1 }
    expect(fabLift(lifted, l1, [send])).toBe(l1)
  })
  test('it drops back once the button has scrolled away', () => {
    const lifted: Box = { ...fab, top: 600, bottom: 656 }
    expect(fabLift(lifted, 100, [])).toBe(0)
  })
  test('it is never pushed off the top of the screen', () => {
    const wall = Array.from({ length: 15 }, (_, i) => box(16, 40 + i * 52))
    const lift = fabLift(fab, 0, wall)
    expect(fab.top - lift).toBeGreaterThanOrEqual(72)
  })
  test('action words are recognised, ordinary text is not', () => {
    for (const t of ['Send', 'Confirm in wallet', 'Swap', 'Bridge USDC', 'Pay now', 'Approve', 'Review payment']) expect(ACTION_LABEL.test(t)).toBe(true)
    for (const t of ['Settings', 'Profile', 'Like', 'Open chat']) expect(ACTION_LABEL.test(t)).toBe(false)
  })
})
