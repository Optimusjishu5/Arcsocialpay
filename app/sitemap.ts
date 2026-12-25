import type { MetadataRoute } from 'next'
import { DOC_PAGES } from '@/site/docs/registry'
import { absoluteUrl, DOCS_LAST_MODIFIED, HOME_LAST_MODIFIED, LEGAL_LAST_MODIFIED } from '@/site/seo'

// Public, indexable pages only. The app screens (/home, /pay, /swap ...), /api/* and the legacy /app redirects
// are deliberately left out: they need a wallet, carry no public content, and are blocked in robots.ts.
// Documentation pages come from the docs registry, so a new doc page is listed automatically.
export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), lastModified: HOME_LAST_MODIFIED, changeFrequency: 'weekly', priority: 1 },
    { url: absoluteUrl('/docs'), lastModified: DOCS_LAST_MODIFIED, changeFrequency: 'monthly', priority: 0.8 },
    ...DOC_PAGES.map((page) => ({
      url: absoluteUrl(`/docs/${page.slug}`),
      lastModified: DOCS_LAST_MODIFIED,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    { url: absoluteUrl('/terms'), lastModified: LEGAL_LAST_MODIFIED, changeFrequency: 'yearly', priority: 0.3 },
    { url: absoluteUrl('/privacy'), lastModified: LEGAL_LAST_MODIFIED, changeFrequency: 'yearly', priority: 0.3 },
  ]
  // One entry per URL, in case a page is ever listed twice.
  const seen = new Set<string>()
  return entries.filter((e) => (seen.has(e.url) ? false : (seen.add(e.url), true)))
}
