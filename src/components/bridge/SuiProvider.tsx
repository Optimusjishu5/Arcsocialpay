'use client'

// Loads the Sui dApp Kit. This file is only imported by the Arc to Sui route, so the rest of the app never downloads it.
// The kit finds installed Sui wallets through the Wallet Standard. Nothing here lists wallets by name.

import { createDAppKit } from '@mysten/dapp-kit-core'
import { DAppKitProvider } from '@mysten/dapp-kit-react'
import type { ReactNode } from 'react'
import { createSuiClient } from '../../lib/suiMint'

type Kit = ReturnType<typeof createDAppKit>
let kit: Kit | null = null

/** One kit for the whole page. It is Mainnet only, so wallets that cannot sign for Sui Mainnet are not offered. */
function getKit(): Kit {
  kit ??= createDAppKit({
    networks: ['mainnet'],
    defaultNetwork: 'mainnet',
    createClient: () => createSuiClient(),
    autoConnect: true,
    slushWalletConfig: { appName: 'SocialPay' },
    storageKey: 'socialpay:sui-wallet',
  }) as Kit
  return kit
}

export default function SuiProvider({ children }: { children: ReactNode }) {
  return <DAppKitProvider dAppKit={getKit() as never}>{children}</DAppKitProvider>
}
