// An endless row of the services SocialPay uses. Names only: no claims, no partner logos beyond the
// marks already in /public. The second copy is hidden from assistive technology.

interface Item { name: string; logo: string }

const ITEMS: Item[] = [
  { name: 'Circle', logo: '/circle-mark.svg' },
  { name: 'Arc', logo: '/chains/arc.svg' },
  { name: 'Uniswap v3', logo: '/routers/uniswap.webp' },
  { name: 'KyberSwap', logo: '/routers/kyberswap.webp' },
  { name: 'AchSwap', logo: '/routers/achswap.webp' },
  { name: 'LI.FI', logo: '/routers/lifi.webp' },
  { name: 'Across', logo: '/routers/across.webp' },
  { name: 'Relay', logo: '/routers/relay.webp' },
]

function Row({ hidden }: { hidden?: boolean }) {
  return (
    <ul className="lp-marquee-row" aria-hidden={hidden || undefined}>
      {ITEMS.map((i) => (
        <li key={i.name} className="lp-marquee-item">
          <span className="lp-marquee-chip">
            <img src={i.logo} alt="" width={22} height={22} loading="lazy" decoding="async" className="h-[22px] w-[22px] rounded-full object-contain" />
          </span>
          <span className="display text-base font-bold sm:text-lg">{i.name}</span>
        </li>
      ))}
    </ul>
  )
}

export function Marquee() {
  return (
    <section aria-label="Services SocialPay works with" className="mx-auto max-w-6xl px-4 pb-6 pt-8 sm:px-6">
      <div className="lp-marquee">
        <div className="lp-marquee-track">
          <Row />
          <Row hidden />
        </div>
      </div>
      <p className="int-muted mt-4 text-center text-sm">Third-party services are labelled as such. Mentioning a service does not imply a partnership.</p>
    </section>
  )
}
