import type { Metadata } from 'next'
import { LegalPage } from '@/site/legal/LegalPage'
import { PRIVACY } from '@/site/legal/content'
import { pageSocial } from '@/site/seo'

const DESCRIPTION = 'What information SocialPay uses, why, and the choices you have.'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: DESCRIPTION,
  alternates: { canonical: '/privacy' },
  ...pageSocial({ title: 'Privacy Policy | SocialPay', description: DESCRIPTION, path: '/privacy' }),
}

export default function PrivacyPage() {
  return <LegalPage doc={PRIVACY} other={{ href: '/terms', label: 'Terms of Service' }} />
}
