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

/**
 * Official logos kept inside the project, so the big coin never depends on a small image from a token list.
 * USDC, EURC and cirBTC come from Circle's brand kit (EURC and cirBTC as SVG, which stay sharp at any size).
 * The USDC file is the 600px PNG the app already used; the official SVG is kept next to it in /tokens.
 */
export const OFFICIAL_COIN_LOGO: Record<string, string> = {
  USDC: '/tokens/usdc.png',
  EURC: '/tokens/eurc.svg',
  CIRBTC: '/tokens/cirbtc.svg',
}

/** The token's own logo, looked up the same way TokenLogo does. */
export function useCoinSrc(token: CoinToken): string | undefined {
  const { tokens } = useArcTokens()
  const official = OFFICIAL_COIN_LOGO[token.symbol.toUpperCase()]
  if (official) return official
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
  /**
   * Draw with no perspective, for the big coins in the middle of the screens. A perspective 3D layer is drawn at a
   * lower resolution, which blurs the logo; without it the face is drawn at the screen's full pixel density.
   */
  crisp?: boolean
  shine?: boolean
  float?: boolean
  shadow?: boolean
  /** Resting pose in degrees. */
  pose?: { rx?: number; ry?: number; rz?: number }
  className?: string
  style?: CSSProperties
}

export function Coin3D({ token, size = 120, layers = 12, thick = 0.13, spin, crisp, shine = true, float, shadow, pose, className = '', style }: CoinProps) {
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
      {src ? <img src={src} alt="" draggable={false} decoding="sync" /> : token.symbol.charAt(0).toUpperCase()}
    </span>
  )
  return (
    <span aria-hidden className={`c3d ${spin ? 'c3d-spin' : ''} ${crisp ? 'c3d-crisp' : ''} ${shine ? 'c3d-shine' : ''} ${float ? 'c3d-float' : ''} ${className}`} style={vars}>
      <span className="c3d-body">
        {Array.from({ length: layers }, (_, i) => <i key={i} className="c3d-edge" style={{ '--i': i } as CSSProperties} />)}
        <span className="c3d-face c3d-front">{inlay}<span className="c3d-gloss" /></span>
        <span className="c3d-face c3d-back">{inlay}<span className="c3d-gloss" /></span>
      </span>
      {shadow && <span className="c3d-shadow" />}
    </span>
  )
}
