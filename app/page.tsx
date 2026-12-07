import { AppGate } from './AppGate'
import { Landing } from '@/site/landing/Landing'

// The landing page is a server component: it is sent as ready-made HTML and only the small interactive
// pieces (header, animated logo) load JavaScript. A payment link (/?pay=0x...) hides it right away (see
// the boot script in layout.tsx), then the app takes over.
export default function Page() {
  return (
    <AppGate>
      <Landing />
    </AppGate>
  )
}
