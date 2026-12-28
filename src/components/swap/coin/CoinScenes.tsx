'use client'

import type { CSSProperties } from 'react'
import { Check } from 'lucide-react'
import { Coin3D, type CoinToken } from './Coin3D'
import './scenes.css'

/** Small seeded random numbers, so the same scene always looks the same. */
function rnd(seed: number) {
  let t = seed + 0x6d2b79f5
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Sizes of the coin-into-slot scene, in px. */
const COIN = 110
const SLOT_W = 150
const SLOT_H = 16
/** How far the coin travels: past the middle of the slot, so it is gone under the lip. */
const DROP = COIN + 12 + 10 + 18

/**
 * The coin being sent drops into a slot, again and again while the transaction is pending.
 * Back to front: the dark slot, the coin (clipped at the middle of the slot, so nothing shows below it),
 * and a light lip over the lower half of the slot. The coin appears, lifts a little, then slides in.
 */
export function SlotScene({ token, height = 240 }: { token: CoinToken; height?: number }) {
  const mid = Math.round(height * 0.7) // the vertical middle of the slot
  return (
    <div className="cs-scene" style={{ height }} aria-hidden>
      <span className="cs-slot" style={{ top: mid - SLOT_H / 2, width: SLOT_W, height: SLOT_H }} />
      <div className="cs-slot-clip" style={{ height: mid }}>
        <div className="cs-slot-coin" style={{ top: mid - COIN - 12, marginLeft: -COIN / 2, '--drop': `${DROP}px` } as CSSProperties}>
          <Coin3D token={token} size={COIN} layers={12} thick={0.12} crisp shine={false} pose={{ rx: 0, ry: -12 }} />
        </div>
      </div>
      <span className="cs-lip" style={{ top: mid, width: SLOT_W, height: SLOT_H / 2 }} />
    </div>
  )
}

interface PileRow { y: number; size: number; n: number; blur: number; z: number }
const ROWS: PileRow[] = [
  { y: 0.43, size: 50, n: 10, blur: 2.2, z: 1 },
  { y: 0.51, size: 64, n: 9, blur: 1.2, z: 1 },
  { y: 0.59, size: 80, n: 7, blur: 0.3, z: 2 },
  { y: 0.67, size: 96, n: 6, blur: 0, z: 3 },
]

/**
 * Target coins raining down on a pile. The rain falls once; the pile settles in
 * behind it. `children` sit in front (the big coin of the complete screen).
 */
export function RainScene({ token, height = 270, children }: { token: CoinToken; height?: number; children?: React.ReactNode }) {
  const r = rnd(7)
  const pile = ROWS.flatMap((row, ri) =>
    Array.from({ length: row.n }, (_, i) => {
      const x = -0.03 + ((i + 0.5 + (r() - 0.5) * 0.7) / row.n) * 1.06
      return { key: `${ri}-${i}`, row, x, rz: r() * 360, rx: 64 + r() * 12, ry: (r() - 0.5) * 16, delay: 0.55 + ri * 0.12 + r() * 0.9 }
    }),
  )
  const rain = Array.from({ length: 12 }, (_, i) => {
    const d = r() // 0 far, 1 near
    const size = Math.round(40 + 56 * d)
    return {
      key: i, d, size, x: 0.04 + r() * 0.92, delay: i * 0.1 + r() * 0.25, dur: 0.95 + r() * 0.7,
      land: height * (0.44 + 0.2 * d) - size / 2 + (r() - 0.5) * 8,
      rx0: (r() - 0.5) * 240 + 360, ry0: (r() - 0.5) * 120, rz0: (r() - 0.5) * 90,
      rx1: 62 + r() * 14, ry1: (r() - 0.5) * 10, rz1: r() * 80 - 40,
    }
  })
  return (
    <div className="cs-scene" style={{ height }} aria-hidden>
      {pile.map((c) => (
        <div
          key={c.key}
          className="cs-abs cs-pile"
          style={{
            left: 0, top: 0, zIndex: c.row.z, filter: c.row.blur ? `blur(${c.row.blur}px)` : undefined,
            '--x': `calc(${c.x * 100}cqw - ${c.row.size / 2}px)`, '--y1': `${Math.round(height * c.row.y - c.row.size / 2)}px`, '--delay': `${c.delay}s`,
          } as CSSProperties}
        >
          <Coin3D token={token} size={c.row.size} layers={7} thick={0.15} shine={false} pose={{ rx: c.rx, ry: c.ry, rz: c.rz }} />
        </div>
      ))}
      {rain.map((c) => (
        <div
          key={c.key}
          className="cs-abs cs-drop"
          style={{
            zIndex: 2 + Math.round(c.d * 2), filter: c.d < 0.4 ? `blur(${((0.4 - c.d) * 3).toFixed(1)}px)` : undefined,
            '--x': `calc(${c.x * 100}cqw - ${c.size / 2}px)`, '--y0': `-${c.size + 30}px`, '--y1': `${Math.round(c.land)}px`,
            '--dur': `${c.dur}s`, '--delay': `${c.delay}s`,
            '--rx0': `${c.rx0}deg`, '--ry0': `${c.ry0}deg`, '--rz0': `${c.rz0}deg`, '--rx1': `${c.rx1}deg`, '--ry1': `${c.ry1}deg`, '--rz1': `${c.rz1}deg`,
          } as CSSProperties}
        >
          <Coin3D token={token} size={c.size} layers={7} thick={0.15} shine={false} />
        </div>
      ))}
      <div className="cs-floor" />
      {children}
    </div>
  )
}

const CONFETTI = ['#f2994a', '#e0518a', '#27ae60', '#3a8dde', '#f2c94c', '#8a5cf0']
export function Confetti({ count = 26 }: { count?: number }) {
  const r = rnd(21)
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const dx = (r() - 0.5) * 220
        return (
          <span
            key={i}
            className="cs-confetti"
            style={{
              left: `${34 + r() * 32}%`, top: `${14 + r() * 14}%`, background: CONFETTI[i % CONFETTI.length], zIndex: 6,
              '--dx': `${dx}px`, '--dy': `${40 + r() * 80}px`, '--rot': `${(r() - 0.5) * 900}deg`,
              '--dur': `${1.5 + r() * 1.1}s`, '--delay': `${0.1 + r() * 0.5}s`,
            } as CSSProperties}
          />
        )
      })}
    </>
  )
}

/** The big coin in front of the pile, with the green check. */
export function HeroCoin({ token, size = 170 }: { token: CoinToken; size?: number }) {
  return (
    <div className="absolute left-1/2 cs-hero" style={{ top: `calc(50% - ${size * 0.5}px)`, zIndex: 5 }}>
      <Coin3D token={token} size={size} layers={20} thick={0.11} shadow crisp pose={{ rx: -4, ry: -20 }} />
      <span
        className="cs-badge absolute grid place-items-center rounded-full"
        style={{ right: size * 0.02, bottom: size * 0.06, width: size * 0.3, height: size * 0.3, background: 'linear-gradient(145deg,#3ed987,#139a55)', border: `${Math.max(3, size * 0.03)}px solid #fff`, boxShadow: '0 8px 18px -6px rgba(10,120,60,.55)' }}
      >
        <Check size={size * 0.17} strokeWidth={3.4} color="#fff" />
      </span>
    </div>
  )
}
