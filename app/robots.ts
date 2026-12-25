import type { MetadataRoute } from 'next'
import { CANONICAL_ORIGIN } from '@/site/seo'

// Everything public (home, /docs, /terms, /privacy, images, /_next assets) stays crawlable.
// Only the wallet app screens, the API and private pay links are kept out of search.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/home',
          '/pay',
          '/swap',
          '/bridge',
          '/activity',
          '/messages',
          '/explore',
          '/alerts',
          '/profile',
          '/analytics',
          '/settings',
          '/app/',
          '/app$',
          '/*?pay=',
        ],
      },
    ],
    sitemap: `${CANONICAL_ORIGIN}/sitemap.xml`,
  }
}
