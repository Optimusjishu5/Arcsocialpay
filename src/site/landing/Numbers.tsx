import { CountUp } from './CountUp'
import { Reveal } from './Reveal'

// Every figure and every label below already appears elsewhere on this page (features and security).

interface Stat { big: React.ReactNode; label: string }

const STATS: Stat[] = [
  { big: <CountUp to={50} />, label: 'Pay up to 50 recipients from a CSV' },
  { big: <><CountUp to={75} />/75</>, label: 'Foundry tests passing' },
  { big: <CountUp to={100} suffix="%" />, label: 'line, branch and function coverage of ArcSocialPay.sol' },
  { big: 'No fees', label: 'The ArcSocialPay contract charges no fees' },
]

export function Numbers() {
  return (
    <section aria-label="ArcSocialPay in numbers" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STATS.map((s, i) => (
          <Reveal key={s.label} tag="li" index={i} className="min-w-0">
            <div className="lp-card lp-stat">
              <p className="display lp-stat-big">{s.big}</p>
              <p className="int-muted mt-3 text-[0.95rem] leading-snug">{s.label}</p>
            </div>
          </Reveal>
        ))}
      </ul>
      <p className="int-muted mt-5 text-center text-sm font-medium">Internal verification, not an independent audit</p>
    </section>
  )
}
