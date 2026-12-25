// Canonical origin and last-change dates used by the sitemap. Keep the dates honest: bump a date only when
// that page's content really changes (Google ignores a lastmod that always says "today").
import type { Metadata } from 'next'
import { LEGAL_UPDATED } from '@/site/legal/content'

/** The one canonical origin. The apex domain (socialpay.online) redirects here. */
export const CANONICAL_ORIGIN = 'https://www.socialpay.online'

/** Same form Next.js writes into <link rel="canonical">: the home page has no trailing slash, other pages none either. */
export const absoluteUrl = (path: string): string => `${CANONICAL_ORIGIN}${path === '/' ? '' : path.replace(/\/+$/, '')}`

/** Landing page content last changed. */
export const HOME_LAST_MODIFIED = new Date('2026-12-25T00:00:00Z')
/** Documentation content last changed. */
export const DOCS_LAST_MODIFIED = new Date('2026-12-24T00:00:00Z')
/** Terms and Privacy carry their own "last updated" date. */
export const LEGAL_LAST_MODIFIED = new Date(`${LEGAL_UPDATED} 00:00:00 UTC`)

const SHARE_IMAGE = '/socialpay-logo-v2-1024%20(1).png'

/**
 * Social sharing tags (Open Graph and X card) for a page other than the home page.
 * A page's own openGraph and twitter replace the site-wide ones in full, so the shared image, site name and card type
 * are repeated here. `path` is the page's canonical path, so og:url always equals the canonical address.
 */
export function pageSocial({ title, description, path }: { title: string; description: string; path: string }): Pick<Metadata, 'openGraph' | 'twitter'> {
  return {
    openGraph: {
      type: 'website',
      url: absoluteUrl(path),
      siteName: 'SocialPay',
      title,
      description,
      locale: 'en_US',
      images: [{ url: SHARE_IMAGE, width: 1024, height: 1024, alt: 'SocialPay Official Preview Image' }],
    },
    twitter: {
      card: 'summary_large_image',
      site: '@SocialPayHQ',
      title,
      description,
      images: [SHARE_IMAGE],
    },
  }
}
