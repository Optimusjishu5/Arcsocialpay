import Link from 'next/link'
import { ArrowDown, ArrowLeftRight, CalendarClock, CircleDollarSign, Compass, FileText, History, MessageSquare, Route, SplitSquareHorizontal, Waypoints } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface Feature { icon: LucideIcon; title: string; text: string; href: string }
interface FeatureGroup { label: string; tone: 'device' | 'services' | 'arc'; items: Feature[]; /** Connector pill shown after the group. */ connector?: string }

const FEATURE_GROUPS: FeatureGroup[] = [
  {
    label: 'Payments', tone: 'device', connector: 'talk about every payment',
    items: [
      { icon: CircleDollarSign, title: 'Send and receive USDC', text: 'Pay any address in USDC. Add a memo that is recorded onchain with the payment.', href: '/docs/send-receive-usdc' },
      { icon: SplitSquareHorizontal, title: 'Batch and split', text: 'Pay up to 50 recipients from a CSV, or split a bill into shareable payment links.', href: '/docs/batch-split-payments' },
      { icon: CalendarClock, title: 'Requests and reminders', text: 'Share a payment request link with an optional amount, note and expiry. Set recurring reminders.', href: '/docs/requests-scheduling' },
    ],
  },
  {
    label: 'Social', tone: 'services', connector: 'move money across tokens and chains',
    items: [
      { icon: MessageSquare, title: 'Chat with in-chat pay', text: 'Direct messages and groups where a payment is one tap away. Private chats are protected by wallet signatures.', href: '/docs/messaging-social' },
      { icon: Compass, title: 'Social feed and tips', text: 'Posts, likes, comments, reposts and follows, with USDC tips sent to authors.', href: '/docs/messaging-social' },
      { icon: History, title: 'Full activity history', text: 'Your complete Arc history in one searchable list, with day groups and CSV export.', href: '/docs/user-guide' },
    ],
  },
  {
    label: 'Swap and bridge', tone: 'arc',
    items: [
      { icon: ArrowLeftRight, title: 'Swap on Arc', text: 'Compare Uniswap v3, KyberSwap and the new AchSwap, route any token with LI.FI, or swap stablecoins with Circle App Kit.', href: '/docs/swap-integration' },
      { icon: Waypoints, title: 'Bridge USDC', text: 'Move USDC with Circle CCTP, or compare Across, Relay and LI.FI routes side by side.', href: '/docs/bridge-integration' },
    ],
  },
]

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24">
      <div className="mb-10 max-w-3xl">
        <p className="int-pill"><span className="int-pill-dot" aria-hidden /> Key features</p>
        <h2 className="display mt-5 text-3xl font-bold text-balance sm:text-4xl lg:text-5xl" style={{ color: 'var(--int-ink)' }}>
          Everything a payment needs,
          <br />
          <span className="int-grad-text">and a way to talk about it</span>
        </h2>
        <p className="int-muted mt-4 text-pretty text-lg leading-relaxed">Pay, split, chat and move money, all from your wallet.</p>
      </div>
      <div className="arch-shell">
        {FEATURE_GROUPS.map((g) => (
          <div key={g.label}>
            <section className="arch-lane" data-tone={g.tone} aria-label={g.label}>
              <h3 className="arch-label"><i aria-hidden /> {g.label}</h3>
              <ul className={`mt-4 grid gap-4 ${g.items.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'}`}>
                {g.items.map((f) => (
                  <li key={f.title}>
                    <Link href={f.href} className="arch-node feat-card site-focus block h-full">
                      <span className="flex items-center gap-3">
                        <span className="int-tile arch-tile" aria-hidden><f.icon size={20} strokeWidth={2.2} /></span>
                        <span className="display text-lg font-bold leading-snug" style={{ color: 'var(--int-ink)' }}>{f.title}</span>
                      </span>
                      <span className="int-muted mt-4 block text-[0.95rem] leading-relaxed">{f.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            {g.connector && (
              <div className="arch-connector" aria-hidden>
                <span className="arch-rule" />
                <span className="arch-pill"><ArrowDown size={15} /> {g.connector}</span>
                <span className="arch-rule" />
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

type IntegrationKind = 'Circle' | 'Arc' | 'Third party'
/** The tile shows an official logo inside a white chip, or a plain icon for services with no single logo. */
type IntegrationMark = { logo: string } | { icon: LucideIcon }
interface Integration { name: string; kind: IntegrationKind; text: string; mark: IntegrationMark }

const INTEGRATIONS: Integration[] = [
  { name: 'USDC, EURC and cirBTC', kind: 'Circle', text: 'Circle tokens on Arc. USDC is the unit for every payment and the gas token.', mark: { logo: '/tokens/usdc.png' } },
  { name: 'Circle App Kit: CCTP bridge', kind: 'Circle', text: 'Native USDC bridging with burn, attestation and mint, including Circle forwarding for delivery.', mark: { logo: '/circle-mark.svg' } },
  { name: 'Circle App Kit: swap', kind: 'Circle', text: 'Stablecoin swaps between USDC, EURC and cirBTC on Arc.', mark: { logo: '/circle-mark.svg' } },
  { name: 'Arc Mainnet', kind: 'Arc', text: 'Chain ID 5042, USDC gas, Arc Explorer for every receipt link.', mark: { logo: '/chains/arc.svg' } },
  { name: 'Uniswap v3, KyberSwap and AchSwap', kind: 'Third party', text: 'Best-price swap quotes and execution on Arc.', mark: { icon: ArrowLeftRight } },
  { name: 'LI.FI, Across and Relay', kind: 'Third party', text: 'Cross-chain routes and any-token swap routing, compared before you sign.', mark: { icon: Route } },
]

function Tile({ mark }: { mark: IntegrationMark }) {
  return (
    <span className="int-tile" aria-hidden>
      {'logo' in mark ? (
        <span className="int-chip"><img src={mark.logo} alt="" width={20} height={20} loading="lazy" decoding="async" className="rounded-full" /></span>
      ) : (
        <mark.icon size={22} strokeWidth={2.2} />
      )}
    </span>
  )
}

export function Integrations() {
  return (
    <section id="integrations" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-6 sm:pb-24">
      <div className="int-panel p-6 sm:p-10 lg:p-14">
        <div className="max-w-3xl">
          <p className="int-pill"><span className="int-pill-dot" aria-hidden /> Integrations</p>
          <h2 className="display mt-5 text-3xl font-bold text-balance sm:text-4xl lg:text-5xl" style={{ color: 'var(--int-ink)' }}>
            Built on Circle and Arc,
            <br />
            <span className="int-grad-text">open to the best routes</span>
          </h2>
          <p className="int-muted mt-4 max-w-2xl text-pretty leading-relaxed">Each integration below is used in the app today. Third-party services are labelled as such. Mentioning a service does not imply a partnership.</p>
        </div>
        <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {INTEGRATIONS.map((i) => (
            <li key={i.name}>
              <div className="int-card" data-kind={i.kind}>
                <div className="flex items-start justify-between gap-3">
                  <Tile mark={i.mark} />
                  <span className="int-tag"><i aria-hidden /> {i.kind}</span>
                </div>
                <div>
                  <h3 className="display text-lg font-bold" style={{ color: 'var(--int-ink)' }}>{i.name}</h3>
                  <p className="int-muted mt-1.5 text-sm leading-relaxed">{i.text}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <Link href="/docs/circle-integrations" className="int-btn site-focus mt-8">
          <FileText size={18} aria-hidden /> Read the Circle integration guide
        </Link>
      </div>
    </section>
  )
}

const STEPS = [
  { title: 'Connect your wallet', text: 'Use an injected wallet such as MetaMask. SocialPay asks it to switch to Arc Mainnet. Nothing is custodied.' },
  { title: 'Approve once', text: 'Allow the ArcSocialPay contract to move USDC up to a limit you pick in Settings, or approve each payment exactly.' },
  { title: 'Pay, chat or move money', text: 'Send USDC with a memo, tip a post, pay inside a chat, swap or bridge. You review the details before signing.' },
  { title: 'See the receipt', text: 'Each transaction is checked against the Arc node and linked to Arc Explorer, then added to your activity.' },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-6 sm:pb-24">
      <div className="int-panel int-panel--how p-6 sm:p-10 lg:p-14">
        <div className="max-w-3xl">
          <p className="int-pill"><span className="int-pill-dot" aria-hidden /> How SocialPay works</p>
          <h2 className="display mt-5 text-3xl font-bold text-balance sm:text-4xl lg:text-5xl" style={{ color: 'var(--int-ink)' }}>
            Four steps from
            <br />
            <span className="int-grad-text">wallet to receipt</span>
          </h2>
        </div>
        <ol className="how-steps mt-12 lg:mt-14">
          {STEPS.map((s, i) => (
            <li key={s.title} className="how-step" data-step={i + 1}>
              <span className="how-num" aria-hidden>{i + 1}</span>
              <div className="how-card">
                <h3 className="display text-xl font-bold text-balance" style={{ color: 'var(--int-ink)' }}>{s.title}</h3>
                <p className="int-muted mt-3 text-[0.95rem] leading-relaxed">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
