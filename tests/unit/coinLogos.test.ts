import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Coin3D, OFFICIAL_COIN_LOGO } from '../../src/components/swap/coin/Coin3D'

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8')

describe('official coin logos kept in the project', () => {
  test('every logo the big coin uses is a file inside the project', () => {
    for (const src of Object.values(OFFICIAL_COIN_LOGO)) expect(existsSync(new URL(`../../public${src}`, import.meta.url))).toBe(true)
  })
  test('EURC, cirBTC and USDC have Circle\'s official vector logo, with no embedded bitmap', () => {
    for (const f of ['eurc', 'cirbtc', 'usdc']) {
      const svg = read(`public/tokens/${f}.svg`)
      expect(svg).toContain('<svg')
      expect(svg).toMatch(/viewBox="0 0 (96|120) (96|120)"/)
      expect(svg).not.toContain('<image')
      expect(svg).not.toContain('data:image')
    }
  })
  test('USDC keeps the 600px logo it always had, so nothing changes in how it looks', () => {
    expect(OFFICIAL_COIN_LOGO.USDC).toBe('/tokens/usdc.png')
  })
  test('the token list points EURC and cirBTC at the vector files', () => {
    const src = read('src/lib/arcTokens.ts')
    expect(src).toMatch(/symbol: 'EURC'[^\n]*logoURI: '\/tokens\/eurc\.svg'/)
    expect(src).toMatch(/symbol: 'cirBTC'[^\n]*logoURI: '\/tokens\/cirbtc\.svg'/)
  })
  test('the coin uses the official file even when the token carries a small list image', () => {
    const h = renderToStaticMarkup(createElement(Coin3D, { token: { symbol: 'cirBTC', logoURI: 'https://example.com/64x64.png' } }))
    expect(h).toContain('src="/tokens/cirbtc.svg"')
    expect(h).not.toContain('64x64')
  })
  test('a token without an official file keeps its own list logo', () => {
    const h = renderToStaticMarkup(createElement(Coin3D, { token: { symbol: 'ARCT', logoURI: 'https://example.com/arct.webp' } }))
    expect(h).toContain('src="https://example.com/arct.webp"')
  })
})

describe('the big coin is drawn sharp', () => {
  test('big coins draw without perspective; the background coins are unchanged', () => {
    const big = renderToStaticMarkup(createElement(Coin3D, { token: { symbol: 'USDC' }, crisp: true }))
    const bg = renderToStaticMarkup(createElement(Coin3D, { token: { symbol: 'USDC' } }))
    expect(big).toContain('c3d-crisp')
    expect(bg).not.toContain('c3d-crisp')
    expect(read('src/components/swap/coin/coin.css')).toMatch(/\.c3d-crisp\s*\{\s*perspective:\s*none/)
  })
  test('the center coins ask for it', () => {
    expect(read('src/components/swap/coin/CoinScenes.tsx').match(/crisp/g)?.length).toBeGreaterThanOrEqual(2)
    expect(read('src/components/swap/coin/SwapFlowScreen.tsx')).toContain('crisp')
  })
  test('no blur or filter on the coin itself, and the big coin is never scaled up', () => {
    const coinCss = read('src/components/swap/coin/coin.css')
    expect(coinCss).not.toMatch(/filter\s*:/)
    const heroKeyframes = /@keyframes cs-hero-in\s*\{[^}]*\}[^}]*\}/.exec(read('src/components/swap/coin/scenes.css'))?.[0] ?? ''
    expect(heroKeyframes).toContain('translate(')
    expect(heroKeyframes).not.toContain('scale')
  })
})
