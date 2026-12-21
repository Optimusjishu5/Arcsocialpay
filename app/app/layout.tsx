import type { ReactNode } from 'react'
import { AppIsland } from '../AppIsland'

// The app lives in this layout, not in a page. A layout is kept alive while the address changes underneath it
// (/app, /app/swap, /app/pay ...), so moving between screens, or pressing Back and Forward, never remounts it:
// the wallet stays connected and nothing reloads.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppIsland />
      {children}
    </>
  )
}
