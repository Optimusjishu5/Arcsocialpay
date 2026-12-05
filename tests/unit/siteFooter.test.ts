// One premium footer: four community cards, a divider, then logo, the remaining links and the notice.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { SiteFooter } from '../../src/site/SiteFooter'
import { CIRCLE_PARTNER_URL, DOCS_URL, EXPLORER_URL, FOOTER_LINKS, GITHUB_URL, MAIL_URL, X_URL } from '../../src/site/links'

const html = renderToStaticMarkup(createElement(SiteFooter))
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Footer with community cards', () => {
  test('has the Community pill and the heading', () => {
    expect(text).toContain('Community')
    expect(text).toContain('Build and')
    expect(html).toMatch(/int-grad-text">talk with us</)
  })
  test('has the community cards with their old links', () => {
    for (const [label, href] of [['Documentation', DOCS_URL], ['GitHub', GITHUB_URL], ['Follow on X', X_URL]] as const) {
      expect(text).toContain(label)
      expect(html).toContain(`href="${href}"`)
    }
    for (const note of ['Guides and reference', 'Open-source code', 'News and updates']) expect(text).toContain(note)
    expect(html.match(/class="foot-card site-focus group"/g)?.length).toBe(MAIL_URL ? 4 : 3)
    if (MAIL_URL) { expect(text).toContain('Contact'); expect(html).toContain(`href="${MAIL_URL}"`) }
    expect(html.match(/class="int-tile foot-tile"/g)?.length).toBe(MAIL_URL ? 4 : 3)
  })
  test('the link row keeps only Website, Arc Explorer and Circle Alliance', () => {
    expect(FOOTER_LINKS.map((l) => l.label)).toEqual(['Website', 'Arc Explorer', 'Circle Alliance'])
    expect(html).toContain(`href="${EXPLORER_URL}"`)
    expect(html).toContain(`href="${CIRCLE_PARTNER_URL}"`)
    const row = html.slice(html.indexOf('aria-label="Footer"'))
    for (const gone of ['Documentation', 'GitHub', 'Follow on X', 'Contact']) expect(row).not.toContain(`>${gone}<`)
  })
  test('shows the original logo, the brand line and the full notice', () => {
    expect(html).toContain('src="/logo-96.png"')
    expect(text).toContain('SocialPay')
    expect(text).toContain('Built on Arc')
    expect(text).toContain('SocialPay runs on Arc Mainnet and moves real USDC. Transactions are final once confirmed. No independent audit report is published for SocialPay. Review every transaction in your wallet before you sign it.')
  })
  test('divider sits between the cards and the brand row, and there is no emoji', () => {
    expect(html.indexOf('foot-divider')).toBeGreaterThan(html.indexOf('foot-card'))
    expect(html.indexOf('foot-divider')).toBeLessThan(html.indexOf('/logo-96.png'))
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
  })
})
