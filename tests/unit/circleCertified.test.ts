import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { CircleCertified } from '../../src/site/landing/CircleCertified'

const html = renderToStaticMarkup(createElement(CircleCertified))
const URL = 'https://partners.circle.com/partner/socialpay'

describe('Circle certificate card', () => {
  test('has the heading, label and description in order', () => {
    const a = html.indexOf('Circle Alliance Program')
    const b = html.indexOf('Certified Member')
    const c = html.indexOf('SocialPay is a certified member of the Circle Alliance Program.')
    const d = html.indexOf('Verified')
    const e = html.indexOf('View certificate')
    const f = html.indexOf('/circle-certified.webp')
    expect(a).toBeGreaterThan(-1)
    expect([a, b, c, d, e, f].every((n) => n > -1)).toBe(true)
    expect(a).toBeLessThan(b)
    expect(b).toBeLessThan(c)
    expect(c).toBeLessThan(d)
    expect(d).toBeLessThan(e)
    expect(e).toBeLessThan(f)
  })

  test('the big Circle logo and the decorative ring are gone', () => {
    expect(html).not.toContain('/circle-logo.svg')
    expect(html).not.toContain('border:40px solid')
  })

  test('the link and the banner both open the partner page safely in a new tab', () => {
    const anchors = html.match(/<a [^>]*>/g) ?? []
    expect(anchors.length).toBe(2)
    for (const a of anchors) {
      expect(a).toContain(`href="${URL}"`)
      expect(a).toContain('target="_blank"')
      expect(a).toContain('rel="noopener noreferrer"')
    }
  })

  test('the banner has a size, alt text and loads lazily', () => {
    expect(html).toMatch(/<img[^>]*alt="Certified Member of the Circle Alliance Program"/)
    expect(html).toContain('width="960"')
    expect(html).toContain('height="502"')
    expect(html).toContain('loading="lazy"')
  })

  test('the Verified pill and the link share one row', () => {
    const row = html.slice(html.indexOf("Verified") - 900, html.indexOf('View certificate') + 50)
    expect(row).toContain('flex-wrap')
    expect(row).toContain('items-center')
  })
})
