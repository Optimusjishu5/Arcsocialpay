import type { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: 'https://www.socialpay.online',
      changeFrequency: 'weekly',
      priority: 1,
    },
  ]
}
