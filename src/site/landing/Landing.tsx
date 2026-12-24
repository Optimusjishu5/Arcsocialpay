import { SiteHeader } from '../SiteHeader'
import { LandingFooter } from './LandingFooter'
import { ProductPreview } from './ProductPreview'
import { Integrations } from './Sections'
import { Features } from './Features'
import { Marquee } from './Marquee'
import { Numbers } from './Numbers'
import { Reveal } from './Reveal'
import './sections.css'
import { Roadmap, Security } from './Trust'
import { CircleCertified } from './CircleCertified'
import { Hero } from './Hero'

import './unify.css'

/** Marketing homepage. Wrapped in .landing-root so a payment link (/?pay=...) can hide it while the app loads. */
export function Landing() {
  return (
    <div className="landing-root site-bg">
      <SiteHeader />
      <main>
        <Hero />
        <Reveal><Marquee /></Reveal>
        <Features />
        <ProductPreview />
        <Integrations />
        <Security />
        <Reveal><CircleCertified /></Reveal>
        <Numbers />
        <Roadmap />
      </main>
      <LandingFooter />
    </div>
  )
}
