import { APP_SEGMENTS } from '../../../src/lib/appRouteNames'

// One page per screen address (/home, /swap, /pay ...), built ahead of time. Any other single-word address
// is a normal 404. The page draws nothing itself: the app is in the layout above and reads the screen from the address.
export const dynamicParams = false

export function generateStaticParams() {
  return APP_SEGMENTS.map((screen) => ({ screen }))
}

export default function ScreenPage() {
  return null
}
