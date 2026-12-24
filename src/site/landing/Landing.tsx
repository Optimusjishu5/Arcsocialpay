import { SiteHeader } from '../SiteHeader'
import { SiteFooter } from '../SiteFooter'
import { ProductPreview } from './ProductPreview'
import { Features, Integrations } from './Sections'
import { Roadmap, Security } from './Trust'
import { CircleCertified } from './CircleCertified'
import { Hero } from './Hero'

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
        <Security />
        <Roadmap />
      </main>
      <SiteFooter />
    </div>
  )
}
