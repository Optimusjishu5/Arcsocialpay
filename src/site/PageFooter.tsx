import { LandingFooter } from './landing/LandingFooter'
import './landing/sections.css'
import './landing/unify.css'

/**
 * The landing page's Community and footer, for the pages that are not the landing page (docs, terms, privacy).
 * The landing styles are scoped to .landing-root, so the footer is wrapped in it to look the same as on the homepage.
 */
export function PageFooter() {
  return (
    <div className="landing-root">
      <LandingFooter />
    </div>
  )
}
