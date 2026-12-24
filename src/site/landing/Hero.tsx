import { Fragment, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { LandingHero } from '@/components/dashboard/LandingHero'
import { APP_URL, DOCS_URL } from '../links'
import { HeroArt } from './HeroArt'
import { HeroParallax } from './HeroParallax'
import './landing.css'

const HEADLINE = ['Social Payments.', 'One Seamless Experience.'] as const

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="lp-pill inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold site-ink" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      {children}
    </span>
  )
}

/** One headline line, revealed letter by letter. Words never break across lines. */
function Line({ text, start, tone }: { text: string; start: number; tone: 'navy' | 'orange' }) {
  let n = start
  return (
    <span className={`lp-line lp-${tone} block`}>
      {text.split(' ').map((word, wi) => (
        <Fragment key={wi}>
          {wi > 0 && ' '}
          <span className="lp-word">
            {[...word].map((ch, ci) => (
              <span key={ci} className="lp-letter" style={{ '--i': n++ } as CSSProperties}>{ch}</span>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

function ArrowSquare() {
  return <span className="lp-btn-arrow" aria-hidden><ArrowUpRight size={16} strokeWidth={2.4} /></span>
}

export function Hero() {
  const firstLength = HEADLINE[0].replace(/ /g, '').length
  return (
    <HeroParallax className="lp-hero relative overflow-hidden">
      <div className="site-grid-bg lp-grid pointer-events-none absolute inset-0" aria-hidden />
      <HeroArt />
      <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-4 pb-48 pt-6 text-center sm:px-6 sm:pb-64 sm:pt-10">
        {/* The box reserves the scaled size, because a transform does not change layout. */}
        <div className="flex h-[230px] w-full items-center justify-center sm:h-[280px]">
          <div className="origin-center scale-[0.9] sm:scale-[1.1]">
            <LandingHero />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Pill><img src="/chains/arc.svg" alt="" width={14} height={14} /> Built on Arc Mainnet</Pill>
          <Pill><img src="/tokens/usdc.png" alt="" width={14} height={14} className="rounded-full" /> USDC-powered</Pill>
        </div>
        <h1 className="display lp-h1 mt-6 max-w-4xl font-bold uppercase">
          <span className="sr-only">Social Payments. One Seamless Experience.</span>
          <span aria-hidden className="block">
            <Line text={HEADLINE[0]} start={0} tone="navy" />
            <Line text={HEADLINE[1]} start={firstLength} tone="orange" />
          </span>
        </h1>
        <p className="lp-lead site-muted mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed sm:text-lg">
          SocialPay brings messaging, a social feed and native USDC payments into one app on Arc. Our mission: make sending money as easy and as personal as sending a message, without giving up control of your funds.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={APP_URL} className="lp-btn site-btn site-focus">Launch App <ArrowSquare /></Link>
          <Link href={DOCS_URL} className="lp-btn lp-btn-docs site-btn-ghost site-focus">Docs <ArrowSquare /></Link>
        </div>
      </div>
    </HeroParallax>
  )
}
