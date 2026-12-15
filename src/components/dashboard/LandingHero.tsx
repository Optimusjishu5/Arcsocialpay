'use client'

import { motion, useReducedMotion } from 'framer-motion'

const SIZE = 248
/** The dashed outer orbit ring sits this far in from the edge, so its diameter is SIZE minus twice that. */
const ORBIT_INSET = 14
const ORBIT_D = SIZE - ORBIT_INSET * 2
/** The S mark is 30% of the outer orbit's diameter, which leaves plenty of room around it and keeps the coins well clear. */
const LOGO_RATIO = 0.3
const LOGO_W = Math.round(ORBIT_D * LOGO_RATIO)
const LOGO_H = Math.round((LOGO_W * 420) / 338)
/** Coin badges: 44px circles, a full turn of the orbit every 24 seconds. */
const COIN = 44
const COIN_ICON = 32
const ORBIT_SECONDS = 24

/** Coins that circle the logo, evenly spaced around the orbit (Circle tokens on Arc). */
const COINS = [
  { symbol: 'USDC', src: '/tokens/usdc.png' },
  { symbol: 'EURC', src: '/tokens/eurc.png' },
  { symbol: 'cirBTC', src: '/tokens/cirbtc.png' },
] as const

/**
 * Animated SocialPay mark for the signed-out dashboard: the logo floats inside a
 * slowly turning aurora, with USDC, EURC and cirBTC coins orbiting it. Motion is switched off
 * for people who ask their device to reduce it.
 */
export function LandingHero() {
  const calm = useReducedMotion()
  const spin = (from = 0, reverse = false) =>
    calm ? undefined : { rotate: reverse ? [from, from - 360] : [from, from + 360] }
  const loop = (seconds: number) => ({ duration: seconds, repeat: Infinity, ease: 'linear' as const })

  return (
    <div className="relative mx-auto" style={{ width: SIZE, height: SIZE }} aria-hidden>
      {/* Aurora glow behind the logo */}
      <motion.div
        className="absolute rounded-full"
        style={{
          inset: 34,
          background: 'conic-gradient(from 0deg, #22d3ee, #3b82f6, #7c3aed, #d946ef, #22d3ee)',
          filter: 'blur(34px)',
          opacity: 0.55,
        }}
        animate={spin()}
        transition={loop(10)}
      />

      {/* Soft pulse rings */}
      {!calm && [0, 1].map((i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{ inset: 64, border: '1.5px solid rgba(99,102,241,0.55)' }}
          initial={{ scale: 1, opacity: 0.5 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeOut', delay: i * 1.8 }}
        />
      ))}

      {/* Orbit track */}
      <span className="absolute rounded-full" style={{ inset: ORBIT_INSET, border: '1px dashed rgba(99,102,241,0.28)' }} />

      {/* Token coins on the dashed ring, 120 degrees apart. Each one turns with the orbit and turns back the same
          amount, so its icon stays upright. They sit above the rings and far outside the logo. */}
      {COINS.map((coin, i) => {
        const offset = (360 / COINS.length) * i
        return (
        <motion.div
          key={coin.symbol}
          className="absolute inset-0"
          style={{ rotate: offset, zIndex: 2 }}
          animate={spin(offset)}
          transition={loop(ORBIT_SECONDS)}
        >
          <motion.span
            className="absolute left-1/2 flex items-center justify-center rounded-full"
            style={{
              top: ORBIT_INSET, width: COIN, height: COIN, marginLeft: -COIN / 2, marginTop: -COIN / 2,
              rotate: -offset,
              background: '#fff',
              boxShadow: '0 8px 20px -8px rgba(37,99,235,0.55), 0 1px 3px rgba(15,23,42,0.12)',
            }}
            animate={spin(-offset, true)}
            transition={loop(ORBIT_SECONDS)}
          >
            <img src={coin.src} alt="" width={COIN_ICON} height={COIN_ICON} draggable={false} className="rounded-full select-none" />
          </motion.span>
        </motion.div>
        )
      })}

      {/* The logo: the S mark alone on a transparent background, no card, border or shadow behind it. */}
      <motion.div
        className="absolute left-1/2 top-1/2"
        style={{ width: LOGO_W, height: LOGO_H, marginLeft: -LOGO_W / 2, marginTop: -LOGO_H / 2, zIndex: 1 }}
        initial={calm ? false : { scale: 0.6, opacity: 0, rotate: -8 }}
        animate={calm ? undefined : { scale: 1, opacity: 1, rotate: 0, y: [0, -9, 0] }}
        transition={calm ? undefined : {
          scale: { type: 'spring', damping: 14, stiffness: 140 },
          opacity: { duration: 0.4 },
          rotate: { type: 'spring', damping: 14, stiffness: 140 },
          y: { duration: 4.2, repeat: Infinity, ease: 'easeInOut', delay: 0.6 },
        }}
      >
        <img src="/socialpay-mark.webp" alt="" width={LOGO_W} height={LOGO_H} draggable={false}
          className="block h-full w-full select-none object-contain" />
      </motion.div>
    </div>
  )
}
