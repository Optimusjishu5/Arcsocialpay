import { ArrowUpRight, Check } from 'lucide-react'
import { CIRCLE_PARTNER_URL } from '../links'

// A scalloped "verified" seal: a circle whose edge ripples 12 times.
const SEAL_PATH = (() => {
  const pts: string[] = []
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2
    const r = 10.6 + Math.cos(a * 12) * 1.15
    pts.push(`${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`)
  }
  return `M${pts.join(' L')} Z`
})()

function VerifiedSeal({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="flex-shrink-0">
      <path d={SEAL_PATH} fill="#3d5af1" style={{ fill: 'var(--int-tag-circle)' }} />
      <path d="M7.6 12.4l3 3 5.8-6.2" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * SocialPay's Circle Alliance Program certificate. It shares the sky card look of every other panel in both themes. The certificate banner is the
 * image supplied for the program; both it and the "View certificate" link open Circle's partner page.
 */
export function CircleCertified() {
  return (
    <section aria-label="Circle Alliance Program certification" className="mx-auto max-w-6xl px-4 pb-12 sm:px-6 sm:pb-16">
      <div
        className="lp-cert mx-auto w-full max-w-xl rounded-[32px] p-6 sm:p-8"
        style={{ background: '#fdfcfa', border: '1px solid rgba(20,27,56,0.08)', boxShadow: '0 28px 60px -28px rgba(20,27,56,0.45), 0 2px 0 rgba(255,255,255,0.6) inset' }}
      >
        <p className="text-base" style={{ color: 'var(--int-muted)' }}>Circle Alliance Program</p>
        <h2 className="display mt-1 flex items-center gap-2.5 text-3xl font-bold leading-tight sm:text-4xl" style={{ color: 'var(--int-ink)', letterSpacing: '-0.02em' }}>
          Certified Member
          <VerifiedSeal size={30} />
        </h2>
        <p className="mt-3 text-base leading-relaxed" style={{ color: 'var(--int-muted)' }}>
          SocialPay is a certified member of the Circle Alliance Program.
        </p>

        {/* The pill and the link sit side by side and wrap only on very narrow screens. */}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold" style={{ background: 'var(--lp-ok-bg)', border: '1px solid var(--lp-ok-border)', color: 'var(--lp-ok-ink)' }}>
            <Check size={16} strokeWidth={3} aria-hidden /> Verified
          </span>
          <a
            href={CIRCLE_PARTNER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="site-focus group inline-flex min-h-[44px] items-center gap-1.5 rounded-md text-base font-semibold transition-all hover:gap-2.5"
            style={{ color: 'var(--int-tag-circle)' }}
          >
            View certificate
            <ArrowUpRight size={18} aria-hidden />
            <span className="sr-only">(opens Circle's partner page in a new tab)</span>
          </a>
        </div>

        <a
          href={CIRCLE_PARTNER_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Certified Member of the Circle Alliance Program (opens Circle's partner page in a new tab)"
          className="site-focus mt-6 block overflow-hidden rounded-2xl transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none"
          style={{ boxShadow: '0 18px 36px -18px rgba(20,27,56,0.5)' }}
        >
          <img
            src="/circle-certified.webp"
            alt="Certified Member of the Circle Alliance Program"
            width={960}
            height={502}
            loading="lazy"
            decoding="async"
            className="block h-auto w-full"
            draggable={false}
          />
        </a>
      </div>
    </section>
  )
}
