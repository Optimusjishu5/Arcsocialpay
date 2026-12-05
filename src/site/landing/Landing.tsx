'use client'

import { LandingHero } from '@/components/dashboard/LandingHero'
import { SiteHeader } from '../SiteHeader'
import { SiteFooter } from '../SiteFooter'
import { ProductPreview } from './ProductPreview'
import { Features, HowItWorks, Integrations } from './Sections'
import { Architecture, Roadmap, Security } from './Trust'
import { CircleCertified } from './CircleCertified'

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold site-ink" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      {children}
    </span>
  )
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="site-grid-bg pointer-events-none absolute inset-0" aria-hidden />
      {/* One centered column: the animated mark sits on the exact middle line of the page, with the
          headline and text centered beneath it. */}
      <div className="relative mx-auto flex max-w-4xl flex-col items-center px-4 pb-16 pt-10 text-center sm:px-6 sm:pb-24 sm:pt-14">
        {/* The box reserves the scaled size, because a transform does not change layout. */}
        <div className="flex h-[260px] w-full items-center justify-center sm:h-[300px]">
          <div className="origin-center scale-100 sm:scale-[1.15]">
            <LandingHero />
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Pill><img src="/chains/arc.svg" alt="" width={14} height={14} /> Built on Arc Mainnet</Pill>
          <Pill><img src="/tokens/usdc.png" alt="" width={14} height={14} className="rounded-full" /> USDC-powered</Pill>
        </div>
        <h1 className="display mt-6 max-w-3xl text-4xl font-bold leading-[1.05] site-ink text-balance sm:text-6xl">
          Social Payments. One Seamless Experience.
        </h1>
        <p className="site-muted mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty">
          SocialPay brings messaging, a social feed and native USDC payments into one app on Arc. Our mission: make sending money as easy and as personal as sending a message, without giving up control of your funds.
        </p>
      </div>
    </section>
  )
}

/** Marketing homepage. Wrapped in .landing-root so a payment link (/?pay=...) can hide it while the app loads. */
export function Landing() {
  return (
    <div className="landing-root site-bg">
      <SiteHeader />
      <main>
        <Hero />
        <CircleCertified />
        <ProductPreview />
        <Features />
        <Integrations />
        <HowItWorks />
        <Architecture />
        <Security />
        <Roadmap />
      </main>
      <SiteFooter />
    </div>
  )
}
