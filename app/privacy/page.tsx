import type { Metadata } from 'next'
import { LegalPage } from '@/site/legal/LegalPage'
import { PRIVACY } from '@/site/legal/content'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'What information SocialPay uses, why, and the choices you have.',
  alternates: { canonical: '/privacy' },
}

export default function PrivacyPage() {
  return <LegalPage doc={PRIVACY} other={{ href: '/terms', label: 'Terms of Service' }} />
}
