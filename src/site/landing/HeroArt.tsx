import type { CSSProperties } from 'react'

// Original SocialPay hero artwork: a soft cloudy sky, big puffy cloud banks (blue and white) with navy and
// orange outlines, a green hill with a few city buildings, floating Circle token coins and chat bubbles.
// It is purely decorative (aria-hidden) and shown in light mode only. Each .lp-layer drifts at its own
// --lp-speed while the page scrolls.

const ORANGE = '#E4572E'
const NAVY = '#14213D'

const vars = (o: Record<string, string | number>) => o as CSSProperties

/** A dome: centre x, radius, and how tall it stands above the ground line (never more than 2 x radius). */
type Dome = readonly [cx: number, r: number, h: number]

const GROUND = 320

const BLUE: Dome[] = [
  [0, 100, 190], [90, 80, 150], [175, 65, 115], [250, 50, 80],
  [1440, 110, 210], [1345, 85, 165], [1255, 70, 125], [1175, 55, 90],
]
const WHITE: Dome[] = [
  [300, 60, 100], [370, 55, 85], [450, 48, 70], [520, 40, 52],
  [690, 45, 55], [750, 50, 64], [810, 42, 52],
  [910, 48, 62], [985, 55, 80], [1065, 60, 98], [1120, 45, 70],
]

const cy = ([, r, h]: Dome) => GROUND - h + r

function CloudBanks() {
  const all = [...BLUE, ...WHITE]
  return (
    <svg viewBox={`0 0 1440 ${GROUND}`} preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false" className="h-full w-full">
      <defs>
        <linearGradient id="lp-blue" gradientUnits="userSpaceOnUse" x1="0" y1="110" x2="0" y2={GROUND}>
          <stop offset="0" stopColor="#8DBDEB" />
          <stop offset="1" stopColor="#3F78BC" />
        </linearGradient>
      </defs>
      {/* Orange rim: every dome a little larger, so only the outer edge of the whole bank shows it. */}
      {all.map((d) => <circle key={`o${d[0]}-${d[1]}`} cx={d[0]} cy={cy(d)} r={d[1] + 4} fill={ORANGE} />)}
      {BLUE.map((d) => (
        <circle key={`b${d[0]}`} cx={d[0]} cy={cy(d)} r={d[1]} fill="url(#lp-blue)" stroke={NAVY} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      ))}
      {WHITE.map((d) => (
        <circle key={`w${d[0]}`} cx={d[0]} cy={cy(d)} r={d[1]} fill="#fff" stroke={NAVY} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      ))}
      {/* Small white puffs on the blue banks. */}
      {([[40, 300, 26], [1400, 296, 30], [1300, 308, 22]] as const).map(([x, y, r]) => (
        <circle key={`p${x}`} cx={x} cy={y} r={r} fill="#fff" stroke={NAVY} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  )
}

// x, width, height of each building on a 150px baseline (only the right-hand group is drawn).
const BUILDINGS: ReadonlyArray<readonly [number, number, number]> = [
  [428, 56, 128], [490, 38, 90], [534, 52, 66], [592, 40, 104], [638, 46, 72], [690, 26, 56],
]

function City() {
  return (
    <svg viewBox="420 0 310 150" aria-hidden focusable="false" className="h-auto w-full" preserveAspectRatio="xMidYMax meet">
      <defs>
        <pattern id="lp-win" width="12" height="16" patternUnits="userSpaceOnUse">
          <rect x="3" y="4" width="5" height="7" rx="1" fill="#fff" fillOpacity=".85" />
        </pattern>
      </defs>
      {BUILDINGS.map(([x, w, h], i) => (
        <g key={x}>
          <rect x={x} y={150 - h} width={w} height={h} fill={i % 2 ? '#CFE3F3' : '#DDEBF6'} stroke="rgba(20,33,61,.45)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <rect x={x + 5} y={150 - h + 6} width={w - 10} height={h - 12} fill="url(#lp-win)" />
        </g>
      ))}
      <path d="M456 22 V4" stroke={ORANGE} strokeWidth="1.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Coin({ src, className, delay }: { src: string; className: string; delay: string }) {
  return (
    <span className={`lp-float absolute ${className}`} style={vars({ '--d': delay })}>
      <img
        src={src} alt="" width={44} height={44} loading="lazy" decoding="async"
        className="h-9 w-9 rounded-full bg-white p-1 sm:h-11 sm:w-11"
        style={{ boxShadow: '0 10px 22px -8px rgba(20,33,61,.35), 0 0 0 1px rgba(20,33,61,.08)' }}
      />
    </span>
  )
}

/** A chat bubble with typing dots and a token coin. It carries no words: it only hints at chat. */
function Bubble({ className, delay, out }: { className: string; delay: string; out?: boolean }) {
  return (
    <span
      className={`lp-float absolute items-center gap-1.5 px-3 py-2.5 ${className}`}
      style={vars({
        '--d': delay,
        background: out ? 'var(--t-bubble-out)' : 'var(--t-bubble-bg)',
        borderRadius: out ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
        boxShadow: '0 12px 26px -12px rgba(20,33,61,.4), 0 0 0 1px rgba(20,33,61,.08)',
      })}
    >
      <img src="/tokens/usdc.png" alt="" width={18} height={18} loading="lazy" decoding="async" className="h-[18px] w-[18px] rounded-full" />
      {[0, 1, 2].map((i) => (
        <i key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: out ? 'var(--t-bubble-out-dots)' : 'var(--t-bubble-dots)' }} />
      ))}
    </span>
  )
}

export function HeroArt() {
  return (
    <div className="lp-art pointer-events-none absolute inset-0 z-0" aria-hidden>
      {/* Soft cloudy sky */}
      <div className="lp-layer absolute inset-0" style={vars({ '--lp-speed': 0.05 })}>
        <div className="lp-sky" />
      </div>

      {/* Green hill and city, tucked behind the cloud banks on the right */}
      <div className="lp-layer absolute inset-0" style={vars({ '--lp-speed': 0.12 })}>
        <div className="absolute -bottom-16 -right-[10%] h-48 w-[62%] rounded-[50%] bg-[#9ACD8C] opacity-90 blur-[14px]" />
        <div className="absolute -bottom-20 right-[22%] h-40 w-[40%] rounded-[50%] bg-[#BFE3B1] opacity-80 blur-[16px]" />
        <div className="absolute bottom-[46px] right-[12%] w-[36%] max-w-[420px] sm:bottom-[64px]">
          <City />
        </div>
      </div>

      {/* Big puffy cloud banks */}
      <div className="lp-layer absolute inset-x-0 bottom-0 h-[190px] sm:h-[270px] lg:h-[320px]" style={vars({ '--lp-speed': 0.2 })}>
        <CloudBanks />
      </div>

      {/* Floating coins and chat bubbles */}
      <div className="lp-layer absolute inset-0" style={vars({ '--lp-speed': 0.4 })}>
        <Coin src="/tokens/usdc.png" className="bottom-[150px] left-4 sm:bottom-[260px] sm:left-[9%]" delay="0s" />
        <Coin src="/tokens/eurc.png" className="bottom-[190px] right-5 sm:bottom-[310px] sm:right-[8%]" delay="-2s" />
        <Coin src="/tokens/cirbtc.png" className="bottom-[200px] left-[22%] hidden sm:block" delay="-4s" />
        <Bubble className="bottom-[96px] right-[28%] flex xl:hidden" delay="-1s" out />
        <Bubble className="left-[5%] top-[40%] hidden xl:flex" delay="-3s" />
        <Bubble className="right-[5%] top-[52%] hidden xl:flex" delay="-5s" out />
      </div>
    </div>
  )
}
