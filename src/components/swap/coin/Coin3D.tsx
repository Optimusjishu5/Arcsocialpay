'use client'

import type { CSSProperties } from 'react'
import { findToken, useArcTokens } from '../../../lib/arcTokens'
import { TONES, type Tone } from '../../dashboard/ui'
import './coin.css'

export interface CoinTone { from: string; to: string }

/** Face colours for well known tokens. Anything else gets a colour from its symbol. */
const KNOWN: Record<string, CoinTone> = {
  USDT: { from: '#4fd1b8', to: '#0e8a84' },
  USDC: { from: '#6db4f5', to: '#2766c0' },
  EURC: { from: '#7d97ff', to: '#3a55c8' },
  AAVE: { from: '#b9adff', to: '#6e5bd8' },
  WETH: { from: '#a9b6e6', to: '#5666a8' },
  ETH: { from: '#a9b6e6', to: '#5666a8' },
  WBTC: { from: '#ffc27a', to: '#d9822b' },
  DAI: { from: '#ffd36b', to: '#e29a14' },
}
const FALLBACK: Tone[] = ['blue', 'violet', 'amber', 'green', 'rose', 'teal', 'indigo', 'pink']

export function coinTone(symbol: string): CoinTone {
  const known = KNOWN[symbol.toUpperCase()]
  if (known) return known
  let h = 0
  for (let i = 0; i < symbol.length; i++) h = (h * 31 + symbol.charCodeAt(i)) >>> 0
  const [from, to] = TONES[FALLBACK[h % FALLBACK.length]]
  return { from, to }
}

export interface CoinToken { symbol: string; logoURI?: string; address?: string }

/** The token's own logo, looked up the same way TokenLogo does. */
export function useCoinSrc(token: CoinToken): string | undefined {
  const { tokens } = useArcTokens()
  const known = token.address ? findToken(tokens, token.address) : tokens.find((t) => t.symbol === token.symbol)
  return token.logoURI ?? known?.logoURI
}

interface CoinProps {
  token: CoinToken
  size?: number
  /** Number of stacked discs that make the edge. More is smoother and heavier. */
  layers?: number
  /** Edge thickness as a share of the width. */
  thick?: number
  spin?: boolean
  shine?: boolean
  float?: boolean
  shadow?: boolean
  /** Resting pose in degrees. */
  pose?: { rx?: number; ry?: number; rz?: number }
  className?: string
  style?: CSSProperties
}

export function Coin3D({ token, size = 120, layers = 12, thick = 0.13, spin, shine = true, float, shadow, pose, className = '', style }: CoinProps) {
  const src = useCoinSrc(token)
  const tone = coinTone(token.symbol)
  const vars = {
    '--s': `${size}px`, '--t': `${Math.round(size * thick * 10) / 10}px`, '--layers': layers,
    '--from': tone.from, '--to': tone.to,
    ...(pose?.rx !== undefined ? { '--rx': `${pose.rx}deg` } : {}),
    ...(pose?.ry !== undefined ? { '--ry': `${pose.ry}deg` } : {}),
    ...(pose?.rz !== undefined ? { '--rz': `${pose.rz}deg` } : {}),
    ...style,
  } as CSSProperties
  const inlay = (
    <span className="c3d-inlay">
      {src ? <img src={src} alt="" draggable={false} /> : token.symbol.charAt(0).toUpperCase()}
    </span>
  )
  return (
    <span aria-hidden className={`c3d ${spin ? 'c3d-spin' : ''} ${shine ? 'c3d-shine' : ''} ${float ? 'c3d-float' : ''} ${className}`} style={vars}>
      <span className="c3d-body">
        {Array.from({ length: layers }, (_, i) => <i key={i} className="c3d-edge" style={{ '--i': i } as CSSProperties} />)}
        <span className="c3d-face c3d-front">{inlay}<span className="c3d-gloss" /></span>
        <span className="c3d-face c3d-back">{inlay}<span className="c3d-gloss" /></span>
      </span>
      {shadow && <span className="c3d-shadow" />}
    </span>
  )
}
