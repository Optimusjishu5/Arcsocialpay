import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChainCapsule } from '../../src/components/bridge/ChainPicker'

const render = (name?: string, label = 'From') => renderToStaticMarkup(createElement(ChainCapsule, { label, name, onOpen() {} }))
const NAMES = ['Arc', 'Ethereum', 'Base', 'Arbitrum One', 'Avalanche C-Chain', 'Polygon PoS', 'Sui', undefined]

describe('chain capsule', () => {
  test('every network gets the very same size, padding, border and radius', () => {
    const shapes = new Set(NAMES.map((n) => {
      const h = render(n)
      // Keep only the button's class and style; the name and logo differ by network.
      return `${/<button[^>]*class="([^"]*)"/.exec(h)?.[1]}|${/<button[^>]*style="([^"]*)"/.exec(h)?.[1]}`
    }))
    expect(shapes.size).toBe(1)
  })
  test('the width is fixed and does not depend on the name', () => {
    expect(render('Arc')).toContain('width:clamp(8.5rem, 40vw, 9.5rem)')
    expect(render('Avalanche C-Chain')).toContain('width:clamp(8.5rem, 40vw, 9.5rem)')
  })
  test('the arrow is inside the same button as the logo and the name, and the name can shorten', () => {
    const h = render('Ethereum')
    const inside = /<button[\s\S]*<\/button>/.exec(h)?.[0] ?? ''
    expect(inside).toContain('lucide-chevron-down')
    expect(inside).toContain('truncate')
    expect(inside).toContain('Ethereum')
  })
  test('From and To differ only in their label', () => {
    expect(render('Arc', 'From').replaceAll('From', 'X')).toBe(render('Arc', 'To').replaceAll('To', 'X'))
  })
})
