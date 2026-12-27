// Brand identity signals: the same name, address and official profiles in the structured data, the page metadata,
// the Community section and the header.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { readFileSync } from 'node:fs'
import RootLayout, { metadata } from '../../app/layout'
import { LandingFooter } from '../../src/site/landing/LandingFooter'
import { SiteHeader } from '../../src/site/SiteHeader'
import { CIRCLE_PARTNER_URL, GITHUB_URL, X_HANDLE, X_LABEL, X_URL } from '../../src/site/links'

const OFFICIAL = {
  site: 'https://www.socialpay.online/',
  x: 'https://x.com/SocialPayHQ',
  github: 'https://github.com/Optimusjishu5/Arcsocialpay',
  circle: 'https://partners.circle.com/partner/socialpay',
}

const layoutHtml = renderToStaticMarkup(createElement(RootLayout, null, createElement('main', null, 'page')))
const scripts = [...layoutHtml.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)]
const graph = (JSON.parse(scripts[0][1]) as { '@graph': Record<string, unknown>[] })['@graph']
const org = graph.filter((n) => n['@type'] === 'Organization')

describe('Organization structured data', () => {
  test('there is exactly one JSON-LD script and exactly one Organization', () => {
    expect(scripts).toHaveLength(1)
    expect(org).toHaveLength(1)
  })
  test('it is named SocialPay and points at the website', () => {
    expect(org[0].name).toBe('SocialPay')
    expect(org[0].url).toBe(OFFICIAL.site)
  })
  test('sameAs holds exactly the official X, GitHub and Circle directory addresses', () => {
    expect(org[0].sameAs).toEqual([OFFICIAL.x, OFFICIAL.github, OFFICIAL.circle])
    expect([X_URL, GITHUB_URL, CIRCLE_PARTNER_URL]).toEqual([OFFICIAL.x, OFFICIAL.github, OFFICIAL.circle])
  })
  test('every node has its own @id, and WebSite and Organization are separate', () => {
    const ids = graph.map((n) => n['@id'])
    expect(new Set(ids).size).toBe(ids.length)
    const site = graph.find((n) => n['@type'] === 'WebSite')!
    expect(site['@id']).not.toBe(org[0]['@id'])
    expect(site.publisher).toEqual({ '@id': org[0]['@id'] })
  })
  test('nothing in the graph claims a profile other than the three official ones', () => {
    const urls = JSON.stringify(graph).match(/https?:\/\/[^"]+/g) ?? []
    for (const u of urls) {
      if (u.startsWith('https://www.socialpay.online')) continue
      if (u === 'https://schema.org') continue
      expect([OFFICIAL.x, OFFICIAL.github, OFFICIAL.circle]).toContain(u)
    }
  })
})

describe('homepage metadata names SocialPay everywhere', () => {
  const og = metadata.openGraph as Record<string, unknown>
  const tw = metadata.twitter as Record<string, unknown>
  const title = (metadata.title as { default: string }).default
  test('title, Open Graph and Twitter card agree', () => {
    expect(title.startsWith('SocialPay')).toBe(true)
    expect(og.title).toBe(title)
    expect(tw.title).toBe(title)
    expect(og.siteName).toBe('SocialPay')
  })
  test('canonical and og:url are the website, and the card names the official X account', () => {
    expect((metadata.metadataBase as URL).origin).toBe('https://www.socialpay.online')
    expect(metadata.alternates?.canonical).toBe('/')
    expect(og.url).toBe(OFFICIAL.site)
    expect(tw.site).toBe(X_HANDLE)
    expect(X_URL).toBe(`https://x.com/${X_HANDLE.slice(1)}`)
  })
})

describe('the official X profile is identified on the public site', () => {
  const footer = renderToStaticMarkup(createElement(LandingFooter))
  const header = renderToStaticMarkup(createElement(SiteHeader))
  const text = footer.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  test('the Community card links to the official profile with the descriptive label', () => {
    expect(X_LABEL).toBe('Follow on X \u2014 Official SocialPay updates (@SocialPayHQ)')
    // The accessible name contains the visible text, so voice control ("click Follow on X") works.
    expect(X_LABEL.startsWith('Follow on X')).toBe(true)
    expect(footer).toContain(`href="${OFFICIAL.x}"`)
    expect(footer).toContain(`aria-label="${X_LABEL}"`)
    expect(text).toContain('Follow on X')
    expect(text).toContain('Official @SocialPayHQ account')
  })
  test('the header icon link has the same label', () => {
    expect(header).toContain(`aria-label="${X_LABEL}"`)
    expect(header).toContain(`href="${OFFICIAL.x}"`)
  })
  test('the footer still links to the Circle directory entry', () => {
    expect(footer).toContain(`href="${OFFICIAL.circle}"`)
  })
})

describe('README', () => {
  test('lists the official website, X profile and Circle directory entry', () => {
    const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8')
    for (const u of [OFFICIAL.site, OFFICIAL.x, OFFICIAL.circle, OFFICIAL.github]) expect(readme).toContain(u)
  })
})
