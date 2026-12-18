// Key features: three layered groups with connector pills, every card's text, links kept.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { Features } from '../../src/site/landing/Sections'

const html = renderToStaticMarkup(createElement(Features))
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Key features section', () => {
  test('header: pill, two-line headline with the gradient, subtitle', () => {
    expect(html).toContain('id="features"')
    expect(text).toContain('Key features')
    expect(text).toContain('Everything a payment needs,')
    expect(html).toMatch(/int-grad-text">and a way to talk about it</)
    expect(text).toContain('Pay, split, chat and move money, all from your wallet.')
  })
  test('three groups: Payments (3), Social (3), Swap and bridge (2), in the three tints', () => {
    expect(html.match(/data-tone="device"/g)?.length).toBe(1)
    expect(html.match(/data-tone="services"/g)?.length).toBe(1)
    expect(html.match(/data-tone="arc"/g)?.length).toBe(1)
    for (const g of ['Payments', 'Social', 'Swap and bridge']) expect(text).toContain(g)
    expect(html.match(/class="arch-node feat-card/g)?.length).toBe(8)
    expect(html.match(/lg:grid-cols-3/g)?.length).toBe(2)
    expect(html.match(/lg:grid-cols-2/g)?.length).toBe(1)
  })
  test('every card keeps its title and text', () => {
    for (const t of [
      'Send and receive USDC', 'Pay any address in USDC. Add a memo that is recorded onchain with the payment.',
      'Batch and split', 'Pay up to 50 recipients from a CSV, or split a bill into shareable payment links.',
      'Requests and reminders', 'Share a payment request link with an optional amount, note and expiry. Set recurring reminders.',
      'Chat with in-chat pay', 'Direct messages and groups where a payment is one tap away. Private chats are protected by wallet signatures.',
      'Social feed and tips', 'Posts, likes, comments, reposts and follows, with USDC tips sent to authors.',
      'Full activity history', 'Your complete Arc history in one searchable list, with day groups and CSV export.',
      'Swap on Arc', 'Compare Uniswap v3, KyberSwap and the new AchSwap, route any token with LI.FI, or swap stablecoins with Circle App Kit.',
      'Bridge USDC', 'Move native USDC with Circle CCTP V2 between Arc and other networks, and from Arc to Sui, or compare Across, Relay and LI.FI routes side by side.',
    ]) expect(text).toContain(t)
  })
  test('the two connector pills sit between the groups', () => {
    expect(html.match(/class="arch-pill"/g)?.length).toBe(2)
    expect(html.indexOf('talk about every payment')).toBeLessThan(html.indexOf('Chat with in-chat pay'))
    expect(html.indexOf('move money across tokens and chains')).toBeLessThan(html.indexOf('Swap on Arc'))
  })
  test('cards still open their docs pages', () => {
    for (const h of ['/docs/send-receive-usdc', '/docs/batch-split-payments', '/docs/requests-scheduling', '/docs/messaging-social', '/docs/user-guide', '/docs/swap-integration', '/docs/bridge-integration'])
      expect(html).toContain(`href="${h}"`)
  })
  test('no emoji', () => {
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
  })
})

describe('Sui on the landing page', () => {
  test('only the bridge card carries the New label, and it says Arc to Sui, never both ways', () => {
    const html = renderToStaticMarkup(createElement(Features))
    expect((html.match(/class="feat-badge"/g) ?? []).length).toBe(1)
    expect(html.indexOf('feat-badge')).toBeGreaterThan(html.indexOf('Bridge USDC'))
    expect(html).toContain('from Arc to Sui')
    expect(html).not.toContain('↔')
  })
})
