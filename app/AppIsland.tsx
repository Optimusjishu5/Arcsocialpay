'use client'

import dynamic from 'next/dynamic'
import { AppLoading } from './AppLoading'

// The SocialPay app itself (wallet, pay, swap, bridge, chat). Wallet, theme and chat state live in
// the browser (localStorage), so it is drawn there only. Every screen address (/home, /swap, /pay ...) opens this same app,
// and it reads the screen from the address bar, so moving between screens never reloads it.
const Root = dynamic(() => import('./root'), { ssr: false, loading: () => <AppLoading /> })

export function AppIsland() {
  return <Root />
}
