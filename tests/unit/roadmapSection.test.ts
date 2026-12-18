// Roadmap: two glass cards, the new Next list, "Up next" on the first two.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { Roadmap } from '../../src/site/landing/Trust'
import { NEXT, SHIPPED } from '../../src/site/roadmap'

const html = renderToStaticMarkup(createElement(Roadmap))
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Roadmap section', () => {
  test('keeps the label, headline and subtext', () => {
    expect(html).toContain('id="roadmap"')
    expect(text).toContain('Roadmap')
    expect(text).toContain('What exists today,')
    expect(html).toMatch(/int-grad-text">and where it can go</)
    expect(text).toContain('Shipped items are live in the app. The next list holds goals, not dated promises.')
  })
  test('shows every shipped item with a green check', () => {
    expect(SHIPPED).toHaveLength(6)
    for (const i of SHIPPED) { expect(text).toContain(i.title); expect(text).toContain(i.text) }
    expect(html.match(/class="sec-check"/g)?.length).toBe(6)
    expect(text).toContain('Live')
  })
  test('the Next list starts with Circle Gateway and Escrow payments, and the two old items are gone', () => {
    expect(NEXT.map((i) => i.title)).toEqual(['Circle Gateway', 'Escrow payments', 'Automated recurring payments', 'More bridge recognition'])
    for (const i of NEXT) { expect(text).toContain(i.title); expect(text).toContain(i.text) }
    expect(text).not.toContain('Explorer source verification')
    expect(text).not.toContain('Independent security review')
    expect(text).toContain('Goals')
  })
  test('only the first two Next items carry the Up next badge', () => {
    expect(html.match(/class="road-badge"/g)?.length).toBe(2)
    expect(html.match(/data-soon="true"/g)?.length).toBe(2)
    expect(html.match(/class="road-dot" aria-hidden/g)?.length).toBe(2)
  })
  test('no emoji', () => {
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
  })
})

describe('Roadmap Sui item', () => {
  test('the shipped Bridge item says Arc to Sui, not both directions', async () => {
    const { SHIPPED } = await import('../../src/site/roadmap')
    const bridge = SHIPPED.find((i: { title: string }) => i.title === 'Bridge')
    expect(bridge?.text).toBe('Circle CCTP V2 (Arc to Sui supported), plus a LI.FI, Across and Relay comparison.')
    expect(bridge?.text).not.toContain('↔')
  })
})
