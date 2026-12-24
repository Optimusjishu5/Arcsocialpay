import { ArrowRight, ArrowUpDown, Check } from 'lucide-react'
import { AppTabs } from './AppTabs'
import { Reveal } from './Reveal'

// "Inside the app": three phone-style mockups of the real screens. Every number and name here is a
// fixed demo value, and the section says so. Nothing is read from a wallet and nothing is clickable.

/** Colors of the phone itself. A phone looks the same in both themes, so these do not follow the site theme. */
const C = {
  ink: '#0F1B33',
  muted: '#6B7690',
  screen: '#F6F7FB',
  card: '#FFFFFF',
  line: '#E3E7F1',
  pill: '#EEF0FF',
  pillInk: '#3B3FCC',
  navy: '#0F1E3A',
  green: '#16A34A',
  greenBg: '#E8F8EE',
  greenLine: '#BDE8CB',
  bubble: '#E9ECF5',
  dot: '#DDE2EE',
}

const FIELD = { background: C.card, border: `1px solid ${C.line}` } as const

function Logo({ src, size = 20 }: { src: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" className="flex-shrink-0 rounded-full" style={{ width: size, height: size }} />
}

function TokenPill({ symbol, logo }: { symbol: string; logo: string }) {
  return (
    <span className="inline-flex flex-shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-sm font-semibold" style={{ background: C.pill, color: C.pillInk }}>
      <Logo src={logo} size={22} />
      {symbol}
    </span>
  )
}

function Field({ label, value, symbol, logo }: { label: string; value: string; symbol: string; logo: string }) {
  return (
    <div className="rounded-2xl p-4" style={FIELD}>
      <p className="text-[13px]" style={{ color: C.muted }}>{label}</p>
      <div className="mt-1.5 flex items-center justify-between gap-3">
        <p className="display text-[30px] font-bold leading-none tabnum" style={{ color: C.ink }}>{value}</p>
        <TokenPill symbol={symbol} logo={logo} />
      </div>
    </div>
  )
}

function ChainCard({ label, name, logo }: { label: string; name: string; logo: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-2xl p-3.5" style={FIELD}>
      <p className="text-[13px]" style={{ color: C.muted }}>{label}</p>
      <div className="mt-2 flex items-center gap-2">
        <Logo src={logo} size={24} />
        <p className="display truncate text-xl font-bold" style={{ color: C.ink }}>{name}</p>
      </div>
    </div>
  )
}

function Cta({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-12 w-full select-none items-center justify-center rounded-2xl text-[15px] font-semibold text-white" style={{ background: C.navy }}>
      {children}
    </div>
  )
}

/** The phone: a dark navy frame with a soft blue glow, around a light screen. */
function Phone({ title, label, summary, children }: { title: string; label: string; summary: string; children: React.ReactNode }) {
  return (
    <figure className="mx-auto w-full max-w-[380px]">
      <div
        className="rounded-[32px] p-3 transition-transform duration-300 motion-safe:hover:-translate-y-1"
        style={{
          background: 'linear-gradient(160deg, #132A4D 0%, #0C1D38 100%)',
          border: '1px solid rgba(148,163,255,0.22)',
          boxShadow: '0 40px 90px -36px rgba(59,91,219,0.65), 0 0 60px -20px rgba(59,91,219,0.35), inset 0 1px 0 rgba(255,255,255,0.06)',
        }}
      >
        <div aria-hidden className="flex min-h-[470px] flex-col rounded-[22px] p-4 sm:p-5 lg:min-h-[500px]" style={{ background: C.screen, color: C.ink }}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="display text-lg font-bold" style={{ color: C.ink }}>{title}</p>
            <p className="text-[13px] font-medium" style={{ color: C.muted }}>{label}</p>
          </div>
          {children}
        </div>
      </div>
      <figcaption className="lp-demo-cap">{summary}</figcaption>
    </figure>
  )
}

function SwapScreen() {
  return (
    <Phone title="Swap" label="Arc Mainnet" summary="Demo swap screen: 100.00 USDC for about 92.41 EURC at 1 USDC to 0.92 EURC.">
      <Field label="You pay" value="100.00" symbol="USDC" logo="/tokens/usdc.png" />
      <div className="relative z-10 -my-[18px] flex justify-center">
        <span
          className="flex h-10 w-10 items-center justify-center rounded-full text-white"
          style={{ background: 'linear-gradient(135deg, #3B82F6 0%, #7C3AED 100%)', boxShadow: `0 8px 18px -6px rgba(99,102,241,0.7), 0 0 0 4px ${C.screen}` }}
        >
          <ArrowUpDown size={18} strokeWidth={2.4} />
        </span>
      </div>
      <Field label="You receive" value="92.41" symbol="EURC" logo="/tokens/eurc.png" />
      <div className="mt-5 flex items-center justify-between gap-3 px-1 text-sm">
        <span style={{ color: C.muted }}>Rate</span>
        <span className="font-medium tabnum" style={{ color: C.ink }}>1 USDC ≈ 0.92 EURC</span>
      </div>
      <div className="mt-auto pt-6"><Cta>Review swap</Cta></div>
    </Phone>
  )
}

function Step({ done, children }: { done?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      {done ? (
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-white" style={{ background: C.green }}><Check size={15} strokeWidth={3} /></span>
      ) : (
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full" style={{ background: C.dot }}><span className="h-1.5 w-1.5 rounded-full" style={{ background: C.muted }} /></span>
      )}
      <span className="text-[15px]" style={{ color: done ? C.ink : C.muted }}>{children}</span>
    </li>
  )
}

function BridgeScreen() {
  return (
    <Phone title="Bridge" label="Circle CCTP" summary="Demo bridge screen: 50.00 USDC from Arc to Base. Burn on Arc and attestation are done, mint on Base is next.">
      <div className="flex items-center gap-2">
        <ChainCard label="From" name="Arc" logo="/chains/arc.svg" />
        <ArrowRight size={18} className="flex-shrink-0" style={{ color: C.muted }} />
        <ChainCard label="To" name="Base" logo="/chains/base.svg" />
      </div>
      <div className="mt-3"><Field label="Amount" value="50.00" symbol="USDC" logo="/tokens/usdc.png" /></div>
      <ol className="mt-5 space-y-3.5 px-1">
        <Step done>Burn on Arc</Step>
        <Step done>Attestation received</Step>
        <Step>Mint on Base</Step>
      </ol>
      <div className="mt-auto pt-6"><Cta>Bridge USDC</Cta></div>
    </Phone>
  )
}

function Bubble({ out, children }: { out?: boolean; children: React.ReactNode }) {
  return (
    <p
      className={`max-w-[82%] rounded-[20px] px-4 py-3 text-[15px] leading-snug ${out ? 'ml-auto' : ''}`}
      style={{ background: out ? C.navy : C.bubble, color: out ? '#FFFFFF' : C.ink }}
    >
      {children}
    </p>
  )
}

function MessagesScreen() {
  return (
    <Phone title="Messages" label="Onchain" summary="Demo messages screen: a friend asks to cover tickets, you reply and send 40 USDC, and a card shows 40.00 USDC sent and settled onchain.">
      <div className="space-y-3">
        <Bubble>Can you cover the tickets? I&apos;ll pay you back.</Bubble>
        <Bubble out>Done. Sending 40 USDC.</Bubble>
        <div className="flex items-center gap-3 rounded-2xl p-3.5" style={{ background: C.greenBg, border: `1px solid ${C.greenLine}` }}>
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-white" style={{ background: C.green }}><Check size={18} strokeWidth={3} /></span>
          <div className="min-w-0">
            <p className="display text-[17px] font-bold tabnum" style={{ color: C.ink }}>40.00 USDC sent</p>
            <p className="text-sm" style={{ color: C.muted }}>Settled onchain</p>
          </div>
        </div>
        <Bubble>Got it. Thanks!</Bubble>
      </div>
      <div className="mt-auto pt-6">
        <div className="flex h-12 items-center rounded-full px-4 text-[15px]" style={{ ...FIELD, color: C.muted }}>Message or send USDC…</div>
      </div>
    </Phone>
  )
}

export function ProductPreview() {
  return (
    <section id="product" className="relative mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24">
      <div className="lp-product-glow pointer-events-none absolute inset-x-0 top-1/3 -z-10 mx-auto h-[420px] max-w-4xl opacity-60" aria-hidden />
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="display text-3xl font-bold site-ink text-balance sm:text-5xl">Inside the app</h2>
        <p className="site-muted mt-3 text-pretty text-base sm:text-lg">Swap, bridge, and message from one place. Preview screens use demo values.</p>
      </div>
      <Reveal className="mt-10">
        <AppTabs
          tabs={[
            { id: 'swap', label: 'Swap', panel: <SwapScreen /> },
            { id: 'bridge', label: 'Bridge', panel: <BridgeScreen /> },
            { id: 'messages', label: 'Messages', panel: <MessagesScreen /> },
          ]}
        />
      </Reveal>
    </section>
  )
}
