import Link from 'next/link'
import { SiteHeader } from '../SiteHeader'
import { SiteFooter } from '../SiteFooter'
import { CONTACT_EMAIL, GITHUB_ISSUES_URL, MAIL_URL } from '../links'
import type { LegalDoc } from './content'

/** A readable legal page that uses the same header and footer as the rest of the site. */
export function LegalPage({ doc, other }: { doc: LegalDoc; other: { href: string; label: string } }) {
  return (
    <div className="site-bg">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <p className="site-eyebrow">Legal</p>
        <h1 className="display mt-2 text-4xl font-bold site-ink text-balance sm:text-5xl">{doc.title}</h1>
        <p className="site-subtle mt-3 text-sm">Last updated {doc.updated}</p>
        <p className="site-muted mt-6 text-lg leading-relaxed text-pretty">{doc.intro}</p>

        <nav aria-label="On this page" className="site-card mt-8 p-5">
          <p className="site-eyebrow mb-2">On this page</p>
          <ol className="grid gap-1 text-sm sm:grid-cols-2">
            {doc.sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="site-focus site-muted hover:site-ink">{i + 1}. {s.title}</a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10">
          {doc.sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24" aria-labelledby={`${s.id}-title`}>
              <h2 id={`${s.id}-title`} className="display text-2xl font-bold site-ink">{i + 1}. {s.title}</h2>
              {s.paragraphs?.map((p) => <p key={p} className="site-muted mt-3 leading-relaxed text-pretty">{p}</p>)}
              {s.bullets && (
                <ul className="site-muted mt-3 list-disc space-y-2 pl-5 leading-relaxed marker:text-[var(--accent)]">
                  {s.bullets.map((b) => <li key={b} className="text-pretty">{b}</li>)}
                </ul>
              )}
            </section>
          ))}

          <section id="contact" className="scroll-mt-24" aria-labelledby="contact-title">
            <h2 id="contact-title" className="display text-2xl font-bold site-ink">Contact</h2>
            <p className="site-muted mt-3 leading-relaxed">
              Questions or requests about this page?{' '}
              {MAIL_URL ? (
                <>Email <a href={MAIL_URL} className="site-focus font-semibold underline underline-offset-2" style={{ color: 'var(--accent)' }}>{CONTACT_EMAIL}</a>, or </>
              ) : null}
              open an issue on{' '}
              <a href={GITHUB_ISSUES_URL} target="_blank" rel="noopener noreferrer" className="site-focus font-semibold underline underline-offset-2" style={{ color: 'var(--accent)' }}>GitHub</a>.
            </p>
            <p className="site-muted mt-3 text-sm">
              See also our <Link href={other.href} className="site-focus font-semibold underline underline-offset-2" style={{ color: 'var(--accent)' }}>{other.label}</Link>.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
