'use client'

import { useState } from 'react'
import { Check, Copy, LogOut, Smartphone } from 'lucide-react'
import { useDAppKit, useWalletConnection, useWallets } from '@mysten/dapp-kit-react'
import { SUI_CCTP } from '../../lib/suiCctp'

/** Where to get a Sui wallet. These are links for people with none installed; installed wallets are found automatically. */
const INSTALL_LINKS = [
  { name: 'Slush', href: 'https://slush.app' },
  { name: 'Phantom', href: 'https://phantom.app' },
  { name: 'Backpack', href: 'https://backpack.app' },
  { name: 'Nightly', href: 'https://nightly.app' },
] as const

const isMobile = () => typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent)
export const shortAddr = (a: string) => `${a.slice(0, 8)}...${a.slice(-6)}`

/** True when the connected account can sign for Sui Mainnet. */
export const onSuiMainnet = (chains: readonly string[]) => chains.includes(SUI_CCTP.chain)

/** Connect, show and disconnect the Sui wallet. Lists only wallets that work with Sui Mainnet. */
export function SuiWalletPanel() {
  const dAppKit = useDAppKit()
  const wallets = useWallets()
  const connection = useWalletConnection()
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function connect(i: number) {
    setError('')
    try { await dAppKit.connectWallet({ wallet: wallets[i] }) } catch (e) { setError(e instanceof Error ? e.message : 'Could not connect that wallet.') }
  }

  if (connection.isConnected) {
    const { wallet, account } = connection
    const mainnet = onSuiMainnet(account.chains)
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-3 rounded-2xl p-3" data-tp="">
          {wallet.icon && <img src={wallet.icon} alt="" width={28} height={28} className="rounded-lg" style={{ width: 28, height: 28 }} />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>{wallet.name}</p>
            <p className="mono truncate text-xs" style={{ color: 'var(--muted)' }}>{account.address}</p>
          </div>
          <button type="button" aria-label="Copy Sui address" className="h-9 w-9 rounded-full flex items-center justify-center" style={{ color: 'var(--muted)' }}
            onClick={() => { void navigator.clipboard?.writeText(account.address); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
          <button type="button" aria-label="Disconnect Sui wallet" className="h-9 w-9 rounded-full flex items-center justify-center" style={{ color: 'var(--muted)' }}
            onClick={() => void dAppKit.disconnectWallet()}>
            <LogOut size={15} />
          </button>
        </div>
        {!mainnet && (
          <p className="px-1 text-xs" style={{ color: 'var(--danger)' }}>This account is not set up for Sui Mainnet. Switch the wallet to Mainnet, then reconnect.</p>
        )}
      </div>
    )
  }

  if (connection.isConnecting || connection.isReconnecting) {
    return <p className="px-1 text-sm" style={{ color: 'var(--muted)' }}>Connecting to your Sui wallet...</p>
  }

  if (wallets.length === 0) {
    const mobile = isMobile()
    return (
      <div className="space-y-2 rounded-2xl p-3 text-sm" data-tp="">
        <p style={{ color: 'var(--ink)' }} className="font-semibold">No Sui wallet found</p>
        {mobile ? (
          <>
            <p style={{ color: 'var(--ink-2)' }}>
              <Smartphone size={14} className="mr-1 inline" aria-hidden />
              On a phone, open this page inside your Sui wallet's built-in browser (Slush, Phantom, Backpack or Nightly), then connect here.
            </p>
            <button type="button" className="text-xs font-semibold underline" style={{ color: 'var(--tone-text)' }}
              onClick={() => void navigator.clipboard?.writeText(window.location.href)}>
              Copy this page's link
            </button>
          </>
        ) : (
          <p style={{ color: 'var(--ink-2)' }}>Install a Sui wallet, then reload this page.</p>
        )}
        <ul className="flex flex-wrap gap-2 pt-1">
          {INSTALL_LINKS.map((l) => (
            <li key={l.name}>
              <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center rounded-full px-3 text-xs font-semibold" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>{l.name}</a>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <ul className="grid gap-2 sm:grid-cols-2">
        {wallets.map((w, i) => (
          <li key={`${w.name}-${i}`}>
            <button type="button" onClick={() => void connect(i)} className="flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-semibold" data-tp="" style={{ color: 'var(--ink)' }}>
              {w.icon && <img src={w.icon} alt="" width={24} height={24} className="rounded-md" style={{ width: 24, height: 24 }} />}
              <span className="truncate">{w.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="px-1 text-xs" style={{ color: 'var(--danger)' }}>{error}</p>}
    </div>
  )
}
