import Link from 'next/link'
import { ArrowLeftRight, FileText, Route } from 'lucide-react'
import { Reveal } from './Reveal'
import type { LucideIcon } from 'lucide-react'

type IntegrationKind = 'Circle' | 'Arc' | 'Third party'
/** The tile shows an official logo inside a white chip, or a plain icon for services with no single logo. */
type IntegrationMark = { logo: string } | { icon: LucideIcon }
interface Integration { name: string; kind: IntegrationKind; text: string; mark: IntegrationMark }

const INTEGRATIONS: Integration[] = [
  { name: 'USDC, EURC and cirBTC', kind: 'Circle', text: 'Circle tokens on Arc. USDC is the unit for every payment and the gas token.', mark: { logo: '/tokens/usdc.png' } },
  { name: 'Circle App Kit: CCTP bridge', kind: 'Circle', text: 'Native USDC bridging with burn, attestation and mint, including Circle forwarding for delivery. Arc to Sui runs on CCTP V2.', mark: { logo: '/circle-mark.svg' } },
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
          {INTEGRATIONS.map((i, n) => (
            <Reveal key={i.name} tag="li" index={n % 3}>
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
            </Reveal>
          ))}
        </ul>
        <Link href="/docs/circle-integrations" className="int-btn site-focus mt-8">
          <FileText size={18} aria-hidden /> Read the Circle integration guide
        </Link>
      </div>
    </section>
  )
}
