// Key features: three cards with three rows each, aligned on a shared grid, every card's text and links kept.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { Features } from '../../src/site/landing/Features'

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
  test('three illustrated cards with three feature rows each', () => {
    for (const g of ['Payments', 'Social', 'Swap and bridge']) expect(text).toContain(g)
    expect(html.match(/class="lp-card /g)?.length).toBe(3)
    expect(html.match(/class="lp-art-box"/g)?.length).toBe(3)
    expect(html.match(/class="lp-feat-row"/g)?.length).toBe(9)
    // Each card holds exactly three rows: the desktop grid has three row tracks for them.
    for (const card of html.split('class="lp-card ').slice(1)) expect(card.match(/class="lp-feat-row"/g)?.length).toBe(3)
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
      'Bridge USDC', 'Move native USDC with Circle CCTP V2 between Arc and other networks, and from Arc to Sui.',
      'Compare routes', 'Compare Across, Relay and LI.FI bridge routes side by side.',
    ]) expect(text).toContain(t)
  })
  test('the two connector pills are gone, with their wrappers', () => {
    expect(html).not.toContain('lp-connector')
    expect(text).not.toContain('talk about every payment')
    expect(text).not.toContain('move money across tokens and chains')
  })
  test('the bridge card has Swap, Bridge (with the New badge) and Compare routes, in that order', () => {
    const bridgeCard = html.slice(html.indexOf('aria-label="Swap and bridge"'))
    const swap = bridgeCard.indexOf('Swap on Arc')
    const bridge = bridgeCard.indexOf('Bridge USDC')
    const compare = bridgeCard.indexOf('Compare routes')
    expect(swap).toBeGreaterThan(-1)
    expect(bridge).toBeGreaterThan(swap)
    expect(compare).toBeGreaterThan(bridge)
    expect(bridgeCard.indexOf('feat-badge')).toBeGreaterThan(bridge)
    expect(bridgeCard.indexOf('feat-badge')).toBeLessThan(compare)
    // The compare row keeps the same icon tile as the others.
    expect(html.match(/class="int-tile lp-tile-sm"/g)?.length).toBe(9)
  })
  test('the cards share one grid (rows line up on desktop) and stack on phones', () => {
    expect(html).toContain('class="lp-fgrid"')
    expect(html.match(/class="lp-card lp-fcard"/g)?.length).toBe(3)
    expect(html.match(/class="lp-frows"/g)?.length).toBe(3)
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
    expect(html).toContain('from Arc to Sui.')
    expect(html).not.toContain('↔')
  })
})
