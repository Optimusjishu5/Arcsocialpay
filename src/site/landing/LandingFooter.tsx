import Link from 'next/link'
import { ArrowUpRight, BookOpen, Github, Mail } from 'lucide-react'
import { XLogo } from '../SiteHeader'
import { DOCS_URL, FOOTER_LINKS, GITHUB_URL, MAIL_URL, X_HANDLE, X_LABEL, X_URL } from '../links'
import { DriftCloud, FooterBank, LineCloud } from './FooterArt'
import { Reveal } from './Reveal'
import './footer.css'

// The Community and footer used on the landing page, and (through PageFooter) on the docs and legal pages.

interface Card { label: string; note: string; href: string; external: boolean; icon: React.ReactNode; /** Accessible name, when the visible text alone is not enough. */ ariaLabel?: string }

/** The community links. Contact shows only when an address is set. */
function cards(): Card[] {
  const list: Card[] = [
    { label: 'Documentation', note: 'Guides and reference', href: DOCS_URL, external: false, icon: <BookOpen size={22} aria-hidden /> },
    { label: 'GitHub', note: 'Open-source code', href: GITHUB_URL, external: true, icon: <Github size={22} aria-hidden /> },
    { label: 'Follow on X', note: `Official ${X_HANDLE} account`, href: X_URL, external: true, icon: <XLogo size={20} />, ariaLabel: X_LABEL },
  ]
  if (MAIL_URL) list.push({ label: 'Contact', note: 'Email the team', href: MAIL_URL, external: false, icon: <Mail size={22} aria-hidden /> })
  return list
}

function CardBody({ card, index }: { card: Card; index: number }) {
  return (
    <>
      <span className="lpf-num" aria-hidden>{String(index + 1).padStart(2, '0')}</span>
      <span className="int-tile lpf-tile" aria-hidden>{card.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="lpf-link-title display"><span className="lpf-underline">{card.label}</span></span>
        <span className="int-muted mt-1 block text-[0.95rem]">{card.note}</span>
      </span>
      <span className="lpf-arrow" aria-hidden><ArrowUpRight size={20} /></span>
    </>
  )
}

export function LandingFooter() {
  const list = cards()
  return (
    <footer className="lpf-root">
      <div className="lpf-sky lpf-art" aria-hidden />
      <div className="lpf-art pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden" aria-hidden>
        <DriftCloud tone="blue" className="left-[-36px] top-[3%] w-36 sm:left-[3%] sm:w-52" dur={26} dx={46} />
        <LineCloud className="right-[2%] top-[9%] w-32 sm:right-[6%] sm:w-48" dur={32} dx={-38} />
        <DriftCloud tone="white" className="right-[-24px] top-[44%] hidden w-32 sm:block lg:right-[3%]" dur={30} dx={-30} />
        <LineCloud className="left-[40%] top-[2%] hidden w-28 lg:block" dur={36} dx={30} />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 pt-20 sm:px-6 sm:pt-28">
        <section id="connect" aria-labelledby="connect-title" className="grid scroll-mt-20 gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
          <Reveal>
            <p className="lp-eyebrow"><span className="lpf-dot" aria-hidden /> Community</p>
            <h2 id="connect-title" className="lpf-title display mt-5 text-balance">
              Build and <span className="int-grad-text">talk with us</span>
            </h2>
          </Reveal>
          <ul className="grid gap-3.5">
            {list.map((card, i) => (
              <Reveal key={card.label} tag="li" index={i}>
                {card.external ? (
                  <a href={card.href} target="_blank" rel="noopener noreferrer" aria-label={card.ariaLabel} className="lpf-card site-focus group"><CardBody card={card} index={i} /></a>
                ) : card.href.startsWith('/') ? (
                  <Link href={card.href} className="lpf-card site-focus group"><CardBody card={card} index={i} /></Link>
                ) : (
                  <a href={card.href} className="lpf-card site-focus group"><CardBody card={card} index={i} /></a>
                )}
              </Reveal>
            ))}
          </ul>
        </section>
      </div>

      {/* The cloud bank rises from the ground line of the footer bar below it. */}
      <div className="lpf-art lpf-bank pointer-events-none relative mt-14 h-[130px] sm:mt-20 sm:h-[190px] lg:h-[230px]" aria-hidden>
        <FooterBank />
      </div>

      <div className="lpf-ground">
        <div className="mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <img src="/logo-96.png" alt="" width={48} height={48} className="rounded-xl" style={{ width: 48, height: 48 }} />
              <p className="display text-xl font-bold" style={{ color: 'var(--int-ink)' }}>
                SocialPay <span className="int-muted font-medium"><span aria-hidden>|</span> Built on Arc</span>
              </p>
            </div>
            <nav aria-label="Footer">
              <ul className="flex flex-wrap gap-x-8 gap-y-1">
                {FOOTER_LINKS.map((l) => (
                  <li key={l.label}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="lpf-link site-focus">{l.label}</a>
                    ) : (
                      <Link href={l.href} className="lpf-link site-focus">{l.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </div>
    </footer>
  )
}
