import Link from 'next/link'
import { ArrowUpRight, BookOpen, Github, Mail } from 'lucide-react'
import { XLogo } from './SiteHeader'
import { DOCS_URL, FOOTER_LINKS, GITHUB_URL, MAIL_URL, X_URL } from './links'

interface Card { label: string; note: string; href: string; external: boolean; icon: React.ReactNode }

/** The four community links. Contact shows only when an address is set. */
function cards(): Card[] {
  const list: Card[] = [
    { label: 'Documentation', note: 'Guides and reference', href: DOCS_URL, external: false, icon: <BookOpen size={22} aria-hidden /> },
    { label: 'GitHub', note: 'Open-source code', href: GITHUB_URL, external: true, icon: <Github size={22} aria-hidden /> },
    { label: 'Follow on X', note: 'News and updates', href: X_URL, external: true, icon: <XLogo size={20} /> },
  ]
  if (MAIL_URL) list.push({ label: 'Contact', note: 'Email the team', href: MAIL_URL, external: false, icon: <Mail size={22} aria-hidden /> })
  return list
}

function CardBody({ card }: { card: Card }) {
  return (
    <>
      <span className="int-tile foot-tile" aria-hidden>{card.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="display block text-lg font-bold" style={{ color: 'var(--int-ink)' }}>{card.label}</span>
        <span className="int-muted mt-0.5 block text-[0.95rem]">{card.note}</span>
      </span>
      <ArrowUpRight size={18} aria-hidden className="foot-arrow flex-shrink-0" />
    </>
  )
}

const linkClass = 'foot-card site-focus group'

export function SiteFooter() {
  const list = cards()
  return (
    <footer className="foot-root">
      <div className="mx-auto max-w-6xl px-4 pb-10 pt-4 sm:px-6">
        <section id="connect" aria-labelledby="connect-title" className="scroll-mt-20">
          <p className="int-pill"><span className="int-pill-dot" aria-hidden /> Community</p>
          <h2 id="connect-title" className="display mt-5 text-3xl font-bold text-balance sm:text-4xl lg:text-5xl" style={{ color: 'var(--int-ink)' }}>
            Build and <span className="int-grad-text">talk with us</span>
          </h2>
          <ul className={`mt-8 grid gap-4 sm:grid-cols-2 ${list.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
            {list.map((card) => (
              <li key={card.label}>
                {card.external ? (
                  <a href={card.href} target="_blank" rel="noopener noreferrer" className={linkClass}><CardBody card={card} /></a>
                ) : card.href.startsWith('/') ? (
                  <Link href={card.href} className={linkClass}><CardBody card={card} /></Link>
                ) : (
                  <a href={card.href} className={linkClass}><CardBody card={card} /></a>
                )}
              </li>
            ))}
          </ul>
        </section>

        <div className="foot-divider" aria-hidden />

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
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className="foot-link site-focus">{l.label}</a>
                  ) : (
                    <Link href={l.href} className="foot-link site-focus">{l.label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <p className="int-muted mt-6 max-w-3xl text-sm leading-relaxed opacity-90">
          SocialPay runs on Arc Mainnet and moves real USDC. Transactions are final once confirmed. No independent audit report is
          published for SocialPay. Review every transaction in your wallet before you sign it.
        </p>
      </div>
    </footer>
  )
}
