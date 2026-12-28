import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AmountCard } from '../../src/components/swap/SwapPanel'

const card = (extra: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(AmountCard, {
  label: 'Sell', value: '1', symbol: 'USDC', tokens: [], onToken() {}, onChange() {}, onPct() {}, ...extra,
}))

describe('amount card quick-fill buttons', () => {
  test('the sell box offers 25%, 50%, 75% and MAX, in an own evenly spaced row for narrow screens', () => {
    const h = card()
    for (const l of ['25%', '50%', '75%', 'MAX']) expect(h).toContain(`>${l}</button>`)
    expect(h).toContain('sw-chips-row')
    expect(h.match(/class="sw-chip-pill"/g)).toHaveLength(4)
    expect(h.match(/sw-chip sw-chip-inline/g)).toHaveLength(4)
  })
  test('a single MAX button (Bridge) stays where it was, with no extra row', () => {
    const h = card({ pcts: [100] })
    expect(h).not.toContain('sw-chips-row')
    expect(h).not.toContain('sw-chip-inline')
    expect(h).toContain('>MAX</button>')
  })
  test('a read-only box has no buttons', () => {
    expect(card({ onChange: undefined })).not.toContain('sw-chip')
  })
  test('the cards above and below the flip button carry the spacing classes', () => {
    expect(card({ flipBelow: true })).toContain('sw-above-flip')
    expect(card({ clearFlip: true })).toContain('sw-clear-flip')
    expect(card()).not.toContain('sw-above-flip')
  })
})
