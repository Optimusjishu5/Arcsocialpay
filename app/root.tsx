'use client'

import { useEffect } from 'react'
import { Providers } from './providers'
import App from '@/App'

// Hosts the app talks to right after it opens. Warming the connections now saves a round trip on the first
// balance read, the first live update and the first price request.
const WARM_HOSTS: { href: string; rel: 'preconnect' | 'dns-prefetch' }[] = [
  { href: 'https://rpc.mainnet.arc.io', rel: 'preconnect' },
  { href: 'https://aggregator-api.kyberswap.com', rel: 'dns-prefetch' },
  { href: 'https://li.quest', rel: 'dns-prefetch' },
  { href: 'https://app.across.to', rel: 'dns-prefetch' },
  { href: 'https://api.relay.link', rel: 'dns-prefetch' },
]

export default function Root() {
  useEffect(() => {
    const added = WARM_HOSTS.map(({ href, rel }) => {
      const link = document.createElement('link')
      link.rel = rel
      link.href = href
      if (rel === 'preconnect') link.crossOrigin = ''
      document.head.appendChild(link)
      return link
    })
    return () => { added.forEach((l) => l.remove()) }
  }, [])

  return (
    <Providers>
      <App />
    </Providers>
  )
}
