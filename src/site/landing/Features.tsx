import Link from 'next/link'
import { ArrowDown, ArrowLeftRight, CalendarClock, CircleDollarSign, Compass, History, MessageSquare, SplitSquareHorizontal, Waypoints } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PaymentsArt, SocialArt, SwapArt } from './FeatureArt'
import { Reveal } from './Reveal'

interface Feature { icon: LucideIcon; title: string; text: string; href: string; /** Small label next to the title. */ badge?: string }
interface FeatureGroup { label: string; art: () => React.JSX.Element; items: Feature[]; /** Connector pill shown after the group. */ connector?: string }

const FEATURE_GROUPS: FeatureGroup[] = [
  {
    label: 'Payments', art: PaymentsArt, connector: 'talk about every payment',
    items: [
      { icon: CircleDollarSign, title: 'Send and receive USDC', text: 'Pay any address in USDC. Add a memo that is recorded onchain with the payment.', href: '/docs/send-receive-usdc' },
      { icon: SplitSquareHorizontal, title: 'Batch and split', text: 'Pay up to 50 recipients from a CSV, or split a bill into shareable payment links.', href: '/docs/batch-split-payments' },
      { icon: CalendarClock, title: 'Requests and reminders', text: 'Share a payment request link with an optional amount, note and expiry. Set recurring reminders.', href: '/docs/requests-scheduling' },
    ],
  },
  {
    label: 'Social', art: SocialArt, connector: 'move money across tokens and chains',
    items: [
      { icon: MessageSquare, title: 'Chat with in-chat pay', text: 'Direct messages and groups where a payment is one tap away. Private chats are protected by wallet signatures.', href: '/docs/messaging-social' },
      { icon: Compass, title: 'Social feed and tips', text: 'Posts, likes, comments, reposts and follows, with USDC tips sent to authors.', href: '/docs/messaging-social' },
      { icon: History, title: 'Full activity history', text: 'Your complete Arc history in one searchable list, with day groups and CSV export.', href: '/docs/user-guide' },
    ],
  },
  {
    label: 'Swap and bridge', art: SwapArt,
    items: [
      { icon: ArrowLeftRight, title: 'Swap on Arc', text: 'Compare Uniswap v3, KyberSwap and the new AchSwap, route any token with LI.FI, or swap stablecoins with Circle App Kit.', href: '/docs/swap-integration' },
      { icon: Waypoints, title: 'Bridge USDC', badge: 'New', text: 'Move native USDC with Circle CCTP V2 between Arc and other networks, and from Arc to Sui, or compare Across, Relay and LI.FI routes side by side.', href: '/docs/bridge-integration' },
    ],
  },
]

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24">
      <div className="mb-10 grid gap-5 lg:grid-cols-3 lg:items-baseline">
        <div className="min-w-0">
          <p className="lp-eyebrow">Key features</p>
        </div>
        <div className="min-w-0 max-w-3xl lg:col-span-2 lg:max-w-none">
          <h2 className="display text-3xl font-medium text-balance sm:text-4xl lg:text-[2.6rem] lg:leading-[1.1]" style={{ color: 'var(--int-ink)' }}>
            Everything a payment needs,
            <br />
            <span className="int-grad-text">and a way to talk about it</span>
          </h2>
          <p className="int-muted mt-4 text-pretty text-lg leading-relaxed">Pay, split, chat and move money, all from your wallet.</p>
        </div>
      </div>
      <ul className="grid gap-5 lg:grid-cols-3">
        {FEATURE_GROUPS.map((g, gi) => (
          <Reveal key={g.label} tag="li" index={gi} className="min-w-0">
            <section className="lp-card lp-feature flex h-full flex-col p-5 sm:p-6" aria-label={g.label}>
              <div className="lp-art-box"><g.art /></div>
              <h3 className="display mt-5 text-2xl font-bold" style={{ color: 'var(--int-ink)' }}>{g.label}</h3>
              <ul className="mt-3 flex-1">
                {g.items.map((f) => (
                  <li key={f.title} className="lp-feat-row">
                    <Link href={f.href} className="site-focus group block rounded-2xl p-3 -mx-3 transition-colors hover:bg-[var(--lp-hover)]">
                      <span className="flex items-center gap-3">
                        <span className="int-tile lp-tile-sm" aria-hidden><f.icon size={18} strokeWidth={2.2} /></span>
                        <span className="display text-base font-bold leading-snug" style={{ color: 'var(--int-ink)' }}>{f.title}</span>
                        {f.badge && <span className="feat-badge">{f.badge}</span>}
                      </span>
                      <span className="int-muted mt-2 block text-[0.93rem] leading-relaxed">{f.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {g.connector && (
                <p className="lp-connector"><ArrowDown size={15} aria-hidden /> {g.connector}</p>
              )}
            </section>
          </Reveal>
        ))}
      </ul>
    </section>
  )
}
