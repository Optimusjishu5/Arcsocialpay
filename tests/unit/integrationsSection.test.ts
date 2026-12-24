// The redesigned Integrations section keeps every word and shows each card with its kind.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { existsSync } from 'node:fs'
import { Integrations } from '../../src/site/landing/Sections'

const html = renderToStaticMarkup(createElement(Integrations))
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Integrations section', () => {
  test('keeps the header and subtext words', () => {
    expect(html).toContain('id="integrations"')
    expect(text).toContain('Integrations')
    expect(text).toContain('Built on Circle and Arc,')
    expect(text).toContain('open to the best routes')
    expect(text).toContain('Each integration below is used in the app today. Third-party services are labelled as such. Mentioning a service does not imply a partnership.')
  })
  test('the second headline line carries the gradient', () => {
    expect(html).toMatch(/int-grad-text">open to the best routes</)
  })
  test('shows all six cards with their existing text', () => {
    for (const t of [
      'USDC, EURC and cirBTC', 'Circle tokens on Arc. USDC is the unit for every payment and the gas token.',
      'Circle App Kit: CCTP bridge', 'Native USDC bridging with burn, attestation and mint, including Circle forwarding for delivery.',
      'Circle App Kit: swap', 'Stablecoin swaps between USDC, EURC and cirBTC on Arc.',
      'Arc Mainnet', 'Chain ID 5042, USDC gas, Arc Explorer for every receipt link.',
      'Uniswap v3, KyberSwap and AchSwap', 'Best-price swap quotes and execution on Arc.',
      'LI.FI, Across and Relay', 'Cross-chain routes and any-token swap routing, compared before you sign.',
    ]) expect(text).toContain(t)
    expect(html.match(/<li[\s>]/g)?.length).toBe(6)
  })
  test('cards are tinted by kind: three Circle, one Arc, two Third party', () => {
    expect(html.match(/data-kind="Circle"/g)?.length).toBe(3)
    expect(html.match(/data-kind="Arc"/g)?.length).toBe(1)
    expect(html.match(/data-kind="Third party"/g)?.length).toBe(2)
  })
  test('uses the official logos that exist in the repo', () => {
    for (const f of ['/tokens/usdc.png', '/circle-mark.svg', '/chains/arc.svg']) {
      expect(html).toContain(`src="${f}"`)
      expect(existsSync(`public${f}`)).toBe(true)
    }
  })
  test('has the guide button linking to the Circle guide', () => {
    expect(html).toMatch(/<a class="int-btn[^>]*href="\/docs\/circle-integrations"/)
    expect(text).toContain('Read the Circle integration guide')
  })
  test('no emoji', () => {
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
  })
})

describe('Sui in the Circle bridge card', () => {
  test('the CCTP card mentions Arc to Sui on CCTP V2', () => {
    const html = renderToStaticMarkup(createElement(Integrations))
    expect(html).toContain('Arc to Sui runs on CCTP V2.')
  })
})
