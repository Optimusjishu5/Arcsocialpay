'use client'

// EURC and cirBTC balances for the connected wallet, read onchain on Arc with one batched call (multicall).
// USDC keeps its own hook (useUsdcBalance) because it also handles pending sends and the saved balance.

import { useEffect } from 'react'
import { erc20Abi } from 'viem'
import { useReadContracts } from 'wagmi'
import { ARC_CHAIN_ID } from '@/chains'
import { BALANCE_TOKENS, type BalanceTokenSymbol } from '../lib/balanceTokens'
import { isLive, onChainEvent } from '../lib/arcLive'

export type TokenReadStatus = 'idle' | 'loading' | 'ok' | 'error'
export interface TokenRead { status: TokenReadStatus; raw?: bigint }

const OTHERS = BALANCE_TOKENS.filter((t) => t.symbol !== 'USDC')

/** `enabled` keeps the reads off until the card needs them (the picker opens, or a non-USDC token is selected). */
export function useArcTokenBalances(address: `0x${string}` | undefined, enabled: boolean) {
  const on = !!address && enabled
  const { data, isLoading, isFetching, isError, refetch } = useReadContracts({
    contracts: OTHERS.map((t) => ({ address: t.address, abi: erc20Abi, functionName: 'balanceOf' as const, args: [address ?? '0x0000000000000000000000000000000000000000'] as const, chainId: ARC_CHAIN_ID })),
    allowFailure: true,
    query: {
      enabled: on,
      refetchInterval: () => (isLive() ? 30_000 : 10_000),
      staleTime: 3_000,
      retry: 3,
      retryDelay: (n) => Math.min(400 * 2 ** n, 3_000),
      refetchOnWindowFocus: true,
    },
  })

  useEffect(() => {
    if (!on) return
    return onChainEvent(() => { void refetch() })
  }, [on, refetch])

  const reads: Partial<Record<BalanceTokenSymbol, TokenRead>> = {}
  OTHERS.forEach((t, i) => {
    const r = data?.[i]
    if (r?.status === 'success' && typeof r.result === 'bigint') reads[t.symbol] = { status: 'ok', raw: r.result }
    else if (r?.status === 'failure') reads[t.symbol] = { status: 'error' }
    else if (!data && isError && !isFetching) reads[t.symbol] = { status: 'error' }
    else reads[t.symbol] = { status: on && (isLoading || isFetching) ? 'loading' : 'idle' }
  })

  return { reads, refetch: () => { void refetch() }, isFetching }
}
