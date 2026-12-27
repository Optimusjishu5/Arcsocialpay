
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { CIRCLE_PARTNER_URL, GITHUB_URL, X_URL } from '@/site/links'

export const metadata: Metadata = {
  metadataBase: new URL('https://www.socialpay.online'),

  title: {
    default: 'SocialPay | Social Payments and USDC on Arc',
    template: '%s | SocialPay',
  },

  description:
    'SocialPay is a social payments app on Arc Mainnet. Send, receive, split, swap and bridge USDC, and chat with your community from one wallet.',

  alternates: {
    canonical: '/',
  },

  openGraph: {
    type: 'website',
    url: 'https://www.socialpay.online/',
    siteName: 'SocialPay',
    title: 'SocialPay | Social Payments and USDC on Arc',
    description:
      'Connect, communicate and manage USDC payments on Arc Mainnet with SocialPay.',
    locale: 'en_US',
    images: [
      {
        url: '/socialpay-logo-v2-1024%20(1).png',
        width: 1024,
        height: 1024,
        alt: 'SocialPay Official Preview Image',
      },
    ],
  },

  twitter: {
    card: 'summary_large_image',
    site: '@SocialPayHQ',
    title: 'SocialPay | Social Payments and USDC on Arc',
    description:
      'Social payments, USDC transfers and blockchain-powered connections on Arc Mainnet.',
    images: ['/socialpay-logo-v2-1024%20(1).png'],
  },

  icons: {
    icon: [
      { url: '/icon-64.png', type: 'image/png', sizes: '64x64' },
    ],
    apple: '/apple-touch-icon-180.png',
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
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

const BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('socialpay:theme:v2');if(t==='dark'){d.classList.add('dark')}else{d.classList.remove('dark')}if(/[?&]pay=/.test(location.search)){d.setAttribute('data-paylink','1')}}catch(e){}})();`

const SITE_ORIGIN = 'https://www.socialpay.online'
/** The homepage address, written the same way in every brand signal (canonical, Open Graph, structured data, sitemap). */
const SITE_HOME = `${SITE_ORIGIN}/`
const ORG_ID = `${SITE_ORIGIN}/#organization`
const WEBSITE_ID = `${SITE_ORIGIN}/#website`
const SOFTWARE_ID = `${SITE_ORIGIN}/#software`
const LOGO_ID = `${SITE_ORIGIN}/#logo`

// Other names people use for the brand. Google's site-name feature reads these from WebSite.
const ALTERNATE_NAMES = ['SocialPay Arc', 'SocialPay on Arc']

// The square SocialPay mark served from /logo.png (512x512). Google wants a square logo of at least 112px.
const LOGO = {
  '@type': 'ImageObject',
  '@id': LOGO_ID,
  url: `${SITE_ORIGIN}/logo.png`,
  contentUrl: `${SITE_ORIGIN}/logo.png`,
  width: 512,
  height: 512,
  caption: 'SocialPay',
}

// One script for the whole site. Profile links come from src/site/links.ts, the same addresses the footer uses.
const SOCIALPAY_SCHEMA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': ORG_ID,
      name: 'SocialPay',
      alternateName: ALTERNATE_NAMES,
      url: SITE_HOME,
      logo: { '@id': LOGO_ID },
      image: { '@id': LOGO_ID },
      description:
        'SocialPay builds a non-custodial social payments app on Arc Mainnet, where people send and receive USDC, chat and post with their community.',
      sameAs: [X_URL, GITHUB_URL, CIRCLE_PARTNER_URL],
    },
    LOGO,
    {
      '@type': 'WebSite',
      '@id': WEBSITE_ID,
      name: 'SocialPay',
      alternateName: ALTERNATE_NAMES,
      url: SITE_HOME,
      description:
        'SocialPay is a social payments app on Arc Mainnet: send, receive, request, split, swap and bridge USDC while connecting with your community.',
      publisher: { '@id': ORG_ID },
      inLanguage: 'en',
    },
    {
      '@type': 'SoftwareApplication',
      '@id': SOFTWARE_ID,
      name: 'SocialPay',
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Web Browser',
      url: SITE_HOME,
      image: { '@id': LOGO_ID },
      description:
        'Send, receive, request, split, batch and schedule USDC payments, swap and bridge between networks, and chat, post and join groups, all from one wallet on Arc Mainnet.',
      publisher: { '@id': ORG_ID },
    },
  ],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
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

        {/* SocialPay Structured Data Schema */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(SOCIALPAY_SCHEMA),
          }}
        />

        {/* Existing Theme and Payment Link Script */}
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>

      <body>{children}</body>
    </html>
  )
}
