'use client'

import { useEffect } from 'react'
import { startArcLive } from '../lib/arcLive'
import { UNI_TOKENS } from '../lib/uniswapArc'
import { SOCIAL_PAY_ADDRESS, isSocialPayConfigured } from '../contracts/arcSocialPay'

/** Keeps one live Arc connection open for the connected wallet. Mount it once, near the top of the app. */
export function useArcLive(address: string | undefined): void {
  useEffect(() => {
    if (!address) return
    return startArcLive(address, {
      tokens: UNI_TOKENS.map((t) => t.address),
      socialPay: isSocialPayConfigured() ? SOCIAL_PAY_ADDRESS : undefined,
    })
  }, [address])
}
