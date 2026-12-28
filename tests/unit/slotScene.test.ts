import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SlotScene } from '../../src/components/swap/coin/CoinScenes'
import { SwapFlowScreen, type SwapFlowScreenProps } from '../../src/components/swap/coin/SwapFlowScreen'
import { bridgeFlowData } from '../../src/components/swap/coin/flowRows'

const css = readFileSync(new URL('../../src/components/swap/coin/scenes.css', import.meta.url), 'utf8')
const scene = (symbol = 'EURC') => renderToStaticMarkup(createElement(SlotScene, { token: { symbol } }))
const style = (html: string, cls: string) => new RegExp(`class="${cls}"[^>]*style="([^"]*)"`).exec(html)?.[1] ?? ''

describe('coin into slot', () => {
  test('the coin is about 110px and the slot is 150px wide and 16px high, clearly wider than the coin', () => {
    const h = scene()
    expect(h).toContain('--s:110px')
    const slot = style(h, 'cs-slot')
    expect(slot).toContain('width:150px')
    expect(slot).toContain('height:16px')
  })
  test('layers go back to front: slot, coin container, then the lip', () => {
    const h = scene()
    const slot = h.indexOf('cs-slot"'), clip = h.indexOf('cs-slot-clip'), lip = h.indexOf('cs-lip')
    expect(slot).toBeGreaterThan(-1)
    expect(slot).toBeLessThan(clip)
    expect(clip).toBeLessThan(lip)
    expect(css).toMatch(/\.cs-slot \{[^}]*z-index: 1/)
    expect(css).toMatch(/\.cs-slot-clip \{[^}]*overflow: hidden[^}]*z-index: 2/)
    expect(css).toMatch(/\.cs-lip \{[^}]*z-index: 3/)
  })
  test('the coin is cut off at the middle of the slot, and the lip covers the lower half of it', () => {
    const h = scene()
    const slotTop = Number(/top:(\d+(?:\.\d+)?)px/.exec(style(h, 'cs-slot'))?.[1])
    const clipHeight = Number(/height:(\d+(?:\.\d+)?)px/.exec(style(h, 'cs-slot-clip'))?.[1])
    const lip = style(h, 'cs-lip')
    expect(clipHeight).toBe(slotTop + 8) // the middle of a 16px slot
    expect(Number(/top:(\d+(?:\.\d+)?)px/.exec(lip)?.[1])).toBe(clipHeight)
    expect(lip).toContain('height:8px')
    expect(css).toMatch(/\.cs-lip \{[^}]*box-shadow/)
  })
  test('one loop: appears, lifts, slides in for 1.5s with ease-in, and repeats while pending', () => {
    expect(css).toMatch(/animation: cs-slot-drop 2\.4s infinite/)
    const frames = /@keyframes cs-slot-drop \{([^}]*\}[^}]*)*\}/.exec(css)?.[0] ?? ''
    expect(frames).toContain('12.5%') // 0.3s to appear
    expect(frames).toContain('25%') // 0.3s to lift
    expect(frames).toMatch(/25%[^}]*ease-in/) // then the slide, which runs until 87.5% = 1.5s later
    expect(frames).toContain('87.5%')
    expect(frames).toMatch(/87\.5%[^}]*var\(--drop\)/)
    expect(2.4 * (0.875 - 0.25)).toBeCloseTo(1.5, 5)
  })
  test('the drop goes far enough to hide the whole coin below the middle of the slot', () => {
    const drop = Number(/--drop:(\d+)px/.exec(scene())?.[1])
    expect(drop).toBeGreaterThanOrEqual(110 + 12 + 10)
  })
  test('it shows the token actually being sent, in a swap and in a bridge', () => {
    expect(scene('EURC')).toContain('src="/tokens/eurc.svg"')
    expect(scene('USDC')).toContain('src="/tokens/usdc.png"')
    const base = { onBack() {}, onConfirm() {}, onDone() {} }
    const swap = renderToStaticMarkup(createElement(SwapFlowScreen, {
      ...base, phase: 'swapping' as SwapFlowScreenProps['phase'], tokenIn: { symbol: 'EURC' }, tokenOut: { symbol: 'USDC' }, amountIn: '2', amountOut: '2.1', rows: [],
    }))
    expect(swap).toContain('cs-slot-coin')
    expect(swap).toContain('/tokens/eurc.svg')
    const b = bridgeFlowData({ from: 'Base', to: 'Arc', amountIn: '1', amountOut: '1', rows: [] })
    const bridge = renderToStaticMarkup(createElement(SwapFlowScreen, { ...base, phase: 'swapping', ...b.data, copy: b.copy }))
    expect(bridge).toContain('cs-slot-coin')
    expect(bridge).toContain('/tokens/usdc.png')
  })
})
