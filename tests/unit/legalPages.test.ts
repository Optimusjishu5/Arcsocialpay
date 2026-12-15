import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { SiteFooter } from '../../src/site/SiteFooter'
import { LegalPage } from '../../src/site/legal/LegalPage'
import { PRIVACY, TERMS } from '../../src/site/legal/content'
import { FOOTER_LINKS } from '../../src/site/links'

const footer = renderToStaticMarkup(createElement(SiteFooter))

describe('footer', () => {
  test('the old notice is gone and Terms and Privacy Policy links are in the link row', () => {
    expect(footer).not.toContain('moves real USDC')
    expect(footer).not.toContain('No independent audit report')
    expect(footer).toContain('href="/terms"')
    expect(footer).toContain('>Terms of Service<')
    expect(footer).toContain('href="/privacy"')
    expect(footer).toContain('>Privacy Policy<')
    expect(FOOTER_LINKS.map((l) => l.label)).toEqual(['Website', 'Arc Explorer', 'Circle Alliance', 'Terms of Service', 'Privacy Policy'])
  })
})

describe('legal pages', () => {
  test('every section has an anchor, a title and some text, and the ids are unique', () => {
    for (const doc of [TERMS, PRIVACY]) {
      const ids = doc.sections.map((s) => s.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const s of doc.sections) {
        expect(s.title.length).toBeGreaterThan(2)
        expect((s.paragraphs?.length ?? 0) + (s.bullets?.length ?? 0)).toBeGreaterThan(0)
      }
    }
  })

  test('each page renders its title, date, table of contents, contact and a link to the other page', () => {
    const terms = renderToStaticMarkup(createElement(LegalPage, { doc: TERMS, other: { href: '/privacy', label: 'Privacy Policy' } }))
    expect(terms).toContain('Terms of Service')
    expect(terms).toContain('Last updated December 15, 2026')
    for (const s of TERMS.sections) expect(terms).toContain(`id="${s.id}"`)
    expect(terms).toContain('id="contact"')
    expect(terms).toContain('href="/privacy"')
    const privacy = renderToStaticMarkup(createElement(LegalPage, { doc: PRIVACY, other: { href: '/terms', label: 'Terms of Service' } }))
    expect(privacy).toContain('Privacy Policy')
    expect(privacy).toContain('href="/terms"')
  })

  test('the pages do not make claims about an audit, and keep the Circle membership wording safe', () => {
    const all = JSON.stringify([TERMS, PRIVACY]).toLowerCase()
    expect(all).not.toContain('audit')
    expect(all).toContain('does not mean that circle endorses')
  })

  test('the privacy page says messages are not end-to-end encrypted and that SocialPay never holds keys', () => {
    const all = JSON.stringify(PRIVACY)
    expect(all).toContain('not end-to-end encrypted')
    expect(all).toContain('never holds your funds or your wallet keys')
  })
})
