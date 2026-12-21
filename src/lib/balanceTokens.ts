// The three tokens the dashboard balance card can show, with their Arc Mainnet addresses and decimals.
// Source: https://docs.arc.io/arc/references/contract-addresses (Mainnet tabs). No testnet value belongs here.

import { formatUnits } from 'viem'

export type BalanceTokenSymbol = 'USDC' | 'EURC' | 'cirBTC'

export interface BalanceToken {
  symbol: BalanceTokenSymbol
  name: string
  /** ERC-20 contract on Arc Mainnet. */
  address: `0x${string}`
  /** ERC-20 decimals (USDC's ERC-20 interface uses 6, not the 18 of the native gas balance). */
  decimals: number
  /** Digits kept after the point when showing a balance. */
  minFraction: number
  maxFraction: number
  /** Local logo for tokens that have no branded icon component. */
  logo?: string
}

export const BALANCE_TOKENS: readonly BalanceToken[] = [
  { symbol: 'USDC', name: 'USD Coin', address: '0x3600000000000000000000000000000000000000', decimals: 6, minFraction: 2, maxFraction: 2 },
  { symbol: 'EURC', name: 'Euro Coin', address: '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1', decimals: 6, minFraction: 2, maxFraction: 2, logo: '/tokens/eurc.png' },
  { symbol: 'cirBTC', name: 'Circle Bitcoin', address: '0x171A4217b86A807A64eB94757Db6849fb4bDbAA0', decimals: 8, minFraction: 2, maxFraction: 8, logo: '/tokens/cirbtc.png' },
]

export const DEFAULT_BALANCE_TOKEN: BalanceTokenSymbol = 'USDC'

export function balanceToken(symbol: BalanceTokenSymbol): BalanceToken {
  return BALANCE_TOKENS.find((t) => t.symbol === symbol) ?? BALANCE_TOKENS[0]
}

const group = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** Exact display of a raw balance: digits are cut, never rounded up, so the card never shows more than you hold. */
export function formatBalance(raw: bigint, token: Pick<BalanceToken, 'decimals' | 'minFraction' | 'maxFraction'>): string {
  const [int, frac = ''] = formatUnits(raw, token.decimals).split('.')
  let f = frac.slice(0, token.maxFraction)
  // Trailing zeros go, but never below the minimum number of digits.
  while (f.length > token.minFraction && f.endsWith('0')) f = f.slice(0, -1)
  f = f.padEnd(token.minFraction, '0')
  return f ? `${group(int)}.${f}` : group(int)
}

const KEY = 'socialpay:balance-token:v1'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>
const browserStorage = (): StorageLike | null => {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null } catch { return null }
}

/** The token this device chose by hand. Nothing saved, or anything unexpected, means USDC. */
export function readTokenChoice(storage: StorageLike | null = browserStorage()): BalanceTokenSymbol {
  try {
    const v = storage?.getItem(KEY)
    return BALANCE_TOKENS.some((t) => t.symbol === v) ? (v as BalanceTokenSymbol) : DEFAULT_BALANCE_TOKEN
  } catch { return DEFAULT_BALANCE_TOKEN }
}

export function saveTokenChoice(symbol: BalanceTokenSymbol, storage: StorageLike | null = browserStorage()): void {
  try { storage?.setItem(KEY, symbol) } catch { /* private mode: the choice just is not remembered */ }
}
