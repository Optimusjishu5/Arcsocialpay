// The "Inside the app" landing section: exact copy, the four logos, and no emoji.
import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProductPreview } from '../../src/site/landing/ProductPreview'

const html = renderToStaticMarkup(createElement(ProductPreview))
const text = html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, ' ')

describe('Inside the app', () => {
  test('has the header and the demo-values subtext', () => {
    expect(text).toContain('Inside the app')
    expect(text).toContain('Swap, bridge, and message from one place. Preview screens use demo values.')
    expect(html).toContain('id="product"')
  })

  test('swap screen', () => {
    for (const s of ['Swap', 'Arc Mainnet', 'You pay', '100.00', 'USDC', 'You receive', '92.41', 'EURC', 'Rate', '1 USDC ≈ 0.92 EURC', 'Review swap']) expect(text).toContain(s)
  })

  test('bridge screen', () => {
    for (const s of ['Bridge', 'Circle CCTP', 'From', 'To', 'Arc', 'Base', 'Amount', '50.00', 'Burn on Arc', 'Attestation received', 'Mint on Base', 'Bridge USDC']) expect(text).toContain(s)
  })

  test('messages screen', () => {
    for (const s of ['Messages', 'Onchain', "Can you cover the tickets? I'll pay you back.", 'Done. Sending 40 USDC.', '40.00 USDC sent', 'Settled onchain', 'Got it. Thanks!', 'Message or send USDC…']) expect(text).toContain(s)
  })

  test('uses the four official logos from the repo', () => {
    for (const f of ['/tokens/usdc.png', '/tokens/eurc.png', '/chains/arc.svg', '/chains/base.svg']) expect(html).toContain(`src="${f}"`)
  })

  test('is a tab set (Swap, Bridge, Messages), and the old preview cards are gone', () => {
    expect(html).toContain('role="tablist"')
    expect(html.match(/role="tab"/g)?.length).toBe(3)
    expect(html.match(/role="tabpanel"/g)?.length).toBe(3)
    // Only the first panel is open; the others stay in the page, hidden.
    expect(html.match(/ hidden=""/g)?.length).toBe(2)
    for (const old of ['USDC payment card', 'Your balance', 'Review payment', 'Optional memo']) expect(text).not.toContain(old)
  })

  test('screens are hidden from screen readers and described by a visible demo caption', () => {
    expect(html.match(/aria-hidden="true"/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
    expect(html.match(/<figcaption class="lp-demo-cap">/g)?.length).toBe(3)
  })

  test('no emoji', () => {
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
  })
})
