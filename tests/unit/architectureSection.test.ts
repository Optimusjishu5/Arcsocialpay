// The Architecture section keeps every word, in three lanes with two labelled connectors.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { Architecture } from '../../src/site/landing/Trust'
import { ARCH_LANES } from '../../src/site/diagrams'

const html = renderToStaticMarkup(createElement(Architecture))
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Architecture section', () => {
  test('keeps the label, headline and subtext', () => {
    expect(html).toContain('id="architecture"')
    expect(text).toContain('Architecture')
    expect(text).toContain('Wallet-first,')
    expect(html).toMatch(/int-grad-text">with a thin service layer</)
    expect(text).toContain('Payments go from your wallet to Arc. SocialPay services handle chat, social data and receipt checks, never your funds.')
  })
  test('shows the three lanes and nine cards with every line of text', () => {
    for (const lane of ARCH_LANES) {
      expect(text).toContain(lane.label)
      for (const n of lane.nodes) {
        expect(text).toContain(n.title)
        for (const l of n.lines) expect(text).toContain(l)
      }
    }
    expect(html.match(/class="arch-node"|class="arch-node" /g)?.length ?? html.match(/arch-node/g)?.length).toBeGreaterThanOrEqual(9)
    expect(html.match(/data-tone=/g)?.length).toBe(3)
  })
  test('has the two connector pills', () => {
    expect(text).toContain('reads and writes over HTTPS and JSON-RPC')
    expect(text).toContain('transactions are signed in your wallet and sent to Arc')
    expect(html.match(/class="arch-pill"/g)?.length).toBe(2)
  })
  test('the web app and ArcSocialPay cards are highlighted', () => {
    expect(html.match(/data-accent="true"/g)?.length).toBe(2)
  })
  test('file paths and the contract address use the code font', () => {
    for (const c of ['src/App.tsx, src/components/', 'src/store/appStore.ts', 'src/server/arcRpc.ts', '0x3b61...bf54', 'src/lib/arcTokens.ts'])
      expect(html).toContain(`class="arch-code">${c}<`)
    expect(html).not.toContain('class="arch-code">app/api/')
  })
  test('no emoji', () => {
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
  })
})
