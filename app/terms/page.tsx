import type { Metadata } from 'next'
import { LegalPage } from '@/site/legal/LegalPage'
import { TERMS } from '@/site/legal/content'
import { pageSocial } from '@/site/seo'

const DESCRIPTION = 'The terms for using SocialPay, a non-custodial payments and social app on Arc Mainnet.'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: DESCRIPTION,
  alternates: { canonical: '/terms' },
  ...pageSocial({ title: 'Terms of Service | SocialPay', description: DESCRIPTION, path: '/terms' }),
}

export default function TermsPage() {
  return <LegalPage doc={TERMS} other={{ href: '/privacy', label: 'Privacy Policy' }} />
}
