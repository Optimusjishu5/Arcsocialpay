import Link from 'next/link'
import { ArrowUpRight, Check, ShieldCheck } from 'lucide-react'
import { ArchitectureShowcase } from './ArchitectureShowcase'
import { SHIPPED, NEXT } from '../roadmap'
import { GITHUB_CONTRACT_URL, OWN_CONTRACTS, explorerAddress } from '../links'

const SECURITY_POINTS = [
  'Your funds stay in your wallet. The contract pulls USDC only for the payment you sign and forwards it in the same call.',
  'The ArcSocialPay contract holds no funds, charges no fees, and has no upgrade or self-destruct path.',
  'A reentrancy lock, an owner pause switch and a two-step ownership transfer protect the contract.',
  'The contract source is public, with a 74-test Foundry suite that includes invariants for USDC conservation.',
  'Amounts use exact integer math. Receipts are checked against the Arc node before they count as confirmed.',
  'Private chat data is tied to a wallet signature, never to an address typed into a request.',
]

const CONTRACT_CHIPS = ['Holds no funds', 'No fees', '74 Foundry tests']

export function Security() {
  const contract = OWN_CONTRACTS[0]
  return (
    <section id="security" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-6 sm:pb-24">
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-12">
        <div>
          <p className="int-pill"><span className="int-pill-dot" aria-hidden /> Security and transparency</p>
          <h2 className="display mt-5 text-3xl font-bold text-balance sm:text-4xl lg:text-5xl" style={{ color: 'var(--int-ink)' }}>
            Open source, minimal
            <br />
            <span className="int-grad-text">contract, honest limits</span>
          </h2>
          <ul className="mt-8 space-y-3">
            {SECURITY_POINTS.map((p) => (
              <li key={p} className="sec-row">
                <span className="sec-check" aria-hidden><Check size={15} strokeWidth={2.6} /></span>
                <span className="int-muted text-base leading-relaxed">{p}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="sec-card lg:mt-10">
          <span className="int-tile sec-shield" aria-hidden><ShieldCheck size={26} strokeWidth={2} /></span>
          <p className="int-muted mt-5 text-base">Contract on Arc Mainnet</p>
          <p className="display mt-1 text-3xl font-bold sm:text-4xl" style={{ color: 'var(--int-ink)' }}>{contract.name}</p>
          <p className="sec-address mono">{contract.address}</p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {CONTRACT_CHIPS.map((c) => <li key={c} className="sec-chip">{c}</li>)}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={explorerAddress(contract.address)} target="_blank" rel="noopener noreferrer" className="int-btn site-focus">View on Arc Explorer <ArrowUpRight size={16} aria-hidden /></a>
            <a href={GITHUB_CONTRACT_URL} target="_blank" rel="noopener noreferrer" className="sec-ghost site-focus">Read the source</a>
          </div>
          <Link href="/docs/security" className="sec-link site-focus mt-6 inline-block text-base font-medium">Security documentation</Link>
        </div>
      </div>
    </section>
  )
}

export function Architecture() {
  return (
    <section id="architecture" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-6 sm:pb-24">
      <div className="mb-10 max-w-3xl">
        <p className="int-pill"><span className="int-pill-dot" aria-hidden /> Architecture</p>
        <h2 className="display mt-5 text-3xl font-bold text-balance sm:text-4xl lg:text-5xl" style={{ color: 'var(--int-ink)' }}>
          Wallet-first,
          <br />
          <span className="int-grad-text">with a thin service layer</span>
        </h2>
        <p className="int-muted mt-4 text-pretty text-lg leading-relaxed">Payments go from your wallet to Arc. SocialPay services handle chat, social data and receipt checks, never your funds.</p>
      </div>
      <ArchitectureShowcase />
    </section>
  )
}

export function Roadmap() {
  return (
    <section id="roadmap" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-6 sm:pb-24">
      <div className="max-w-3xl">
        <p className="int-pill"><span className="int-pill-dot" aria-hidden /> Roadmap</p>
        <h2 className="display mt-5 text-3xl font-bold text-balance sm:text-4xl lg:text-5xl" style={{ color: 'var(--int-ink)' }}>
          What exists today,
          <br />
          <span className="int-grad-text">and where it can go</span>
        </h2>
        <p className="int-muted mt-4 text-pretty text-lg leading-relaxed">Shipped items are live in the app. The next list holds goals, not dated promises.</p>
      </div>
      <div className="mt-10 grid gap-5 lg:grid-cols-2 lg:gap-6">
        <div className="road-card" data-kind="shipped">
          <div className="flex items-center gap-3">
            <h3 className="display text-2xl font-bold sm:text-3xl" style={{ color: 'var(--int-ink)' }}>Shipped</h3>
            <span className="road-tag">Live</span>
          </div>
          <ul className="road-list">
            {SHIPPED.map((i) => (
              <li key={i.title} className="road-item">
                <span className="sec-check" aria-hidden><Check size={15} strokeWidth={2.6} /></span>
                <div>
                  <p className="display text-lg font-bold" style={{ color: 'var(--int-ink)' }}>{i.title}</p>
                  <p className="int-muted mt-1 leading-relaxed">{i.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="road-card" data-kind="next">
          <div className="flex items-center gap-3">
            <h3 className="display text-2xl font-bold sm:text-3xl" style={{ color: 'var(--int-ink)' }}>Next</h3>
            <span className="road-tag">Goals</span>
          </div>
          <ul className="road-list">
            {NEXT.map((i) => (
              <li key={i.title} className="road-item">
                <span className="road-dot" data-soon={i.upNext ? 'true' : undefined} aria-hidden />
                <div>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="display text-lg font-bold" style={{ color: 'var(--int-ink)' }}>{i.title}</span>
                    {i.upNext && <span className="road-badge">Up next</span>}
                  </p>
                  <p className="int-muted mt-1 leading-relaxed">{i.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
