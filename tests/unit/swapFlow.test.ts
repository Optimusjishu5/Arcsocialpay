import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { phaseAfterSettle } from '../../src/components/swap/coin/useSwapFlow'
import { bridgeFlowData, quoteFlowData } from '../../src/components/swap/coin/flowRows'
import { coinTone } from '../../src/components/swap/coin/Coin3D'
import { SwapFlowScreen, type SwapFlowScreenProps } from '../../src/components/swap/coin/SwapFlowScreen'
import type { ArcToken } from '../../src/lib/arcTokens'
import type { SwapQuote } from '../../src/lib/swapProviders'

const tok = (symbol: string, decimals: number): ArcToken => ({ symbol, decimals, address: `0x${symbol.padEnd(40, '0')}`, name: symbol, sources: [] }) as unknown as ArcToken
const quote: SwapQuote = {
  provider: 'kyber', amountIn: 850_240_000n, amountOut: 2_821_139_000_000_000_000n, minOut: 2_807_000_000_000_000_000n,
  spender: null, tx: { to: '0x0000000000000000000000000000000000000001', data: '0x', value: 0n },
  details: [{ label: 'Route', value: 'x' }, { label: 'Pool fee', value: '0.05%' }], fetchedAt: 0,
}
const props = (phase: SwapFlowScreenProps['phase']): SwapFlowScreenProps => ({
  phase, ...quoteFlowData({ quote, tokenIn: tok('USDT', 6), tokenOut: tok('AAVE', 18), amountIn: '850.24', routeName: 'KyberSwap', slippageBps: 50 }),
  onBack() {}, onConfirm() {}, onDone() {}, canConfirm: true, status: 'Confirm in your wallet...',
})
const html = (phase: SwapFlowScreenProps['phase']) => renderToStaticMarkup(createElement(SwapFlowScreen, props(phase)))

describe('swap flow phases', () => {
  test('a new transaction hash celebrates', () => {
    expect(phaseAfterSettle('0xnew', '')).toBe('rain')
    expect(phaseAfterSettle('0xnew', '0xold')).toBe('rain')
  })
  test('a failed or refused swap closes the screens, never celebrates', () => {
    expect(phaseAfterSettle('', '')).toBe('closed')
    expect(phaseAfterSettle('', '0xold')).toBe('closed')
  })
  test('an old hash from an earlier swap is not a new success', () => {
    expect(phaseAfterSettle('0xold', '0xold')).toBe('closed')
  })
})

describe('swap flow data', () => {
  test('uses the real quote figures and the chosen slippage', () => {
    const d = quoteFlowData({ quote, tokenIn: tok('USDT', 6), tokenOut: tok('AAVE', 18), amountIn: '850.24', routeName: 'KyberSwap', slippageBps: 50 })
    expect(d.amountIn).toBe('850.24')
    expect(d.amountOut).toBe('2.821139')
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]))
    expect(rows.Route).toBe('KyberSwap')
    expect(rows['Max slippage']).toBe('0.5%')
    expect(rows['Minimum received']).toBe('2.807 AAVE')
    expect(rows['Pool fee']).toBe('0.05%')
    expect(d.rows.filter((r) => r.label === 'Route')).toHaveLength(1)
  })
  test('coin colours are stable per token', () => {
    expect(coinTone('USDT')).toEqual(coinTone('usdt'))
    expect(coinTone('SOMETHING')).toEqual(coinTone('SOMETHING'))
    expect(coinTone('USDT')).not.toEqual(coinTone('AAVE'))
  })
})

describe('swap flow screens', () => {
  test('review shows both amounts, the rows and a confirm button', () => {
    const h = html('review')
    expect(h).toContain('Review swap')
    expect(h).toContain('850.24')
    expect(h).toContain('2.821139')
    expect(h).toContain('Minimum received')
    expect(h).toContain('Confirm swap')
  })
  test('swapping names both tokens and shows what the wallet is asked', () => {
    const h = html('swapping')
    expect(h).toContain('Swapping USDT for AAVE')
    expect(h).toContain('Confirm in your wallet...')
  })
  test('rain keeps the swapping text and has no done button yet', () => {
    const h = html('rain')
    expect(h).toContain('Swapping USDT for AAVE')
    expect(h).not.toContain('>Done<')
  })
  test('complete shows the amount, the quoted-figure note and the done button', () => {
    const h = html('complete')
    expect(h).toContain('Swap complete')
    expect(h).toContain('+2.821139')
    expect(h).toContain('From 850.24 USDT')
    expect(h).toContain('Shown as quoted')
    expect(h).toContain('>Done<')
  })
  test('confirm is off while the price refreshes', () => {
    const h = renderToStaticMarkup(createElement(SwapFlowScreen, { ...props('review'), canConfirm: false }))
    expect(h).toMatch(/btn-glossy[^>]*disabled/)
  })
})

describe('bridge screens', () => {
  const b = bridgeFlowData({ from: 'Base', to: 'Arc', amountIn: '10', amountOut: '9.98', rows: [{ label: 'Route', value: 'Circle CCTP', icon: 'route' }] })
  const bridgeHtml = (phase: SwapFlowScreenProps['phase'], hide = false) =>
    renderToStaticMarkup(createElement(SwapFlowScreen, { phase, ...b.data, copy: b.copy, onBack() {}, onConfirm() {}, onDone() {}, onHide: hide ? () => {} : undefined, status: 'Burn on source chain...' }))

  test('data uses the same coin on both sides and the real networks', () => {
    expect(b.data.tokenIn.symbol).toBe('USDC')
    expect(b.data.tokenOut.symbol).toBe('USDC')
    expect(b.data.rows.map((r) => r.value)).toEqual(['Base', 'Arc', 'Circle CCTP'])
    expect(b.copy.title).toBe('Bridging USDC from Base to Arc')
  })
  test('while it runs it names the networks, shows the real step and offers to hide the screen', () => {
    const h = bridgeHtml('swapping', true)
    expect(h).toContain('Bridging USDC from Base to Arc')
    expect(h).toContain('Burn on source chain...')
    expect(h).toContain('The transfer keeps going')
    expect(h).not.toContain('Swapping')
  })
  test('without a hide handler there is no hide button', () => {
    expect(bridgeHtml('swapping')).not.toContain('The transfer keeps going')
  })
  test('complete says bridge complete and shows the source network', () => {
    const h = bridgeHtml('complete')
    expect(h).toContain('Bridge complete')
    expect(h).toContain('+9.98')
    expect(h).toContain('From 10 USDC on Base')
    expect(h).not.toContain('Swap complete')
  })
})
