import type { Metadata } from 'next'
import { LegalPage } from '@/site/legal/LegalPage'
import { TERMS } from '@/site/legal/content'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'The terms for using SocialPay, a non-custodial payments and social app on Arc Mainnet.',
  alternates: { canonical: '/terms' },
}

export default function TermsPage() {
  return <LegalPage doc={TERMS} other={{ href: '/privacy', label: 'Privacy Policy' }} />
}
