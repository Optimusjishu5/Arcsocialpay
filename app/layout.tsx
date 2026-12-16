
import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'SocialPay | Social Payments on Arc',
    template: '%s | SocialPay',
  },
  description:
    'SocialPay combines messaging, a social feed and native USDC payments on Arc Mainnet. Send, request, split, swap and bridge USDC from one app.',
  icons: {
    icon: [{ url: '/icon-64.png', type: 'image/png', sizes: '64x64' }],
    apple: '/apple-touch-icon-180.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0d1b2f' },
    { media: '(prefers-color-scheme: light)', color: '#f9f9fc' },
  ],
}

const BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var raw=localStorage.getItem('arc-socialpay-v1');var t=raw?JSON.parse(raw).theme:null;if(t==='light'){d.classList.remove('dark')}else{d.classList.add('dark')}if(/[?&]pay=/.test(location.search)){d.setAttribute('data-paylink','1')}}catch(e){}})();`

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
        />

        {/* SocialPay Organization Schema */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'SocialPay',
              url: 'https://www.socialpay.online/',
              description:
                'A blockchain-powered social payment platform built on Arc Mainnet, supporting USDC payments and social features.',
              sameAs: [
                'https://x.com/SocialPayHQ',
                'https://github.com/Optimusjishu5/Arcsocialpay',
                'https://partners.circle.com/partner/socialpay',
              ],
            }),
          }}
        />

        {/* Existing Theme and Payment Link Script */}
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
