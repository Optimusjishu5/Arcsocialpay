import type { CSSProperties } from 'react'

// Original SocialPay hero artwork: hand-drawn clouds with thin orange outlines, soft green hills, a small
// city, floating Circle token coins and chat bubbles. It is purely decorative (aria-hidden) and shown in
// light mode only. Each .lp-layer drifts at its own --lp-speed while the page scrolls.

const ORANGE = '#E4572E'

const vars = (o: Record<string, string | number>) => o as CSSProperties

function Cloud({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 240 110" fill="none" aria-hidden focusable="false" className={className} style={style}>
      <path
        d="M34 94 C10 94 4 66 28 60 C24 38 52 24 72 40 C82 14 122 10 134 36 C150 22 184 30 186 54 C212 50 232 70 214 88 C208 95 198 95 190 94 Z"
        fill="#fff" fillOpacity=".78" stroke={ORANGE} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
      />
      <path d="M58 76 C66 66 80 66 88 74" stroke={ORANGE} strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d="M130 66 C139 58 152 60 158 67" stroke={ORANGE} strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// x, width, height of each building on a 150px baseline.
const BUILDINGS: ReadonlyArray<readonly [number, number, number]> = [
  [20, 46, 70], [74, 36, 100], [116, 54, 60], [176, 40, 120], [222, 58, 84], [286, 34, 64], [326, 50, 110],
  [382, 40, 78], [428, 56, 128], [490, 38, 90], [534, 52, 66], [592, 40, 104], [638, 46, 72], [690, 26, 56],
]

function City() {
  return (
    <svg viewBox="0 0 720 150" aria-hidden focusable="false" className="h-auto w-full" preserveAspectRatio="xMidYMax meet">
      <defs>
        <pattern id="lp-win" width="12" height="16" patternUnits="userSpaceOnUse">
          <rect x="3" y="4" width="5" height="7" rx="1" fill="#fff" fillOpacity=".85" />
        </pattern>
      </defs>
      {BUILDINGS.map(([x, w, h], i) => (
        <g key={x}>
          <rect x={x} y={150 - h} width={w} height={h} fill={i % 2 ? '#CFE3F3' : '#DDEBF6'} stroke="rgba(20,33,61,.28)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <rect x={x + 5} y={150 - h + 6} width={w - 10} height={h - 12} fill="url(#lp-win)" />
        </g>
      ))}
      {/* Two rooftop accents in the brand orange. */}
      <path d="M196 30 V12 M428 22 V4" stroke={ORANGE} strokeWidth="1.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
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
        background: out ? '#14213d' : '#fff',
        borderRadius: out ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
        boxShadow: '0 12px 26px -12px rgba(20,33,61,.4), 0 0 0 1px rgba(20,33,61,.08)',
      })}
    >
      <img src="/tokens/usdc.png" alt="" width={18} height={18} loading="lazy" decoding="async" className="h-[18px] w-[18px] rounded-full" />
      {[0, 1, 2].map((i) => (
        <i key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: out ? 'rgba(255,255,255,.7)' : 'rgba(20,33,61,.35)' }} />
      ))}
    </span>
  )
}

export function HeroArt() {
  return (
    <div className="lp-art pointer-events-none absolute inset-0 z-0" aria-hidden>
      {/* Far clouds */}
      <div className="lp-layer absolute inset-0" style={vars({ '--lp-speed': 0.1 })}>
        <Cloud className="absolute -left-10 top-[5%] w-[46%] max-w-[300px] sm:left-[3%]" />
        <Cloud className="absolute -right-12 top-[15%] w-[42%] max-w-[260px] sm:right-[2%]" />
        <Cloud className="absolute left-[4%] top-[48%] hidden w-[22%] max-w-[200px] opacity-80 lg:block" />
        <Cloud className="absolute right-[6%] top-[58%] hidden w-[18%] max-w-[170px] opacity-80 lg:block" />
      </div>

      {/* Soft green hills behind the city */}
      <div className="lp-layer absolute inset-0" style={vars({ '--lp-speed': 0.16 })}>
        <div className="absolute -bottom-24 -left-[20%] h-64 w-[80%] rounded-[50%] bg-[#BFE3B1] opacity-80 blur-[14px]" />
        <div className="absolute -bottom-28 -right-[15%] h-60 w-[75%] rounded-[50%] bg-[#A9D79B] opacity-80 blur-[14px]" />
        <div className="absolute -bottom-20 left-[20%] h-48 w-[70%] rounded-[50%] bg-[#CBEABF] opacity-90 blur-[12px]" />
      </div>

      {/* City */}
      <div className="lp-layer absolute inset-0" style={vars({ '--lp-speed': 0.22 })}>
        <div className="absolute inset-x-0 bottom-5 mx-auto w-full max-w-[900px] px-2 sm:bottom-8">
          <City />
        </div>
      </div>

      {/* Front hill */}
      <div className="lp-layer absolute inset-0" style={vars({ '--lp-speed': 0.3 })}>
        <div className="absolute -inset-x-[10%] -bottom-36 h-56 rounded-[50%] bg-[#9ACD8C] blur-[10px]" />
      </div>

      {/* Floating coins and chat bubbles */}
      <div className="lp-layer absolute inset-0" style={vars({ '--lp-speed': 0.42 })}>
        <Coin src="/tokens/usdc.png" className="left-3 top-[9%] sm:left-[8%] sm:top-[10%]" delay="0s" />
        <Coin src="/tokens/eurc.png" className="right-3 top-[20%] sm:right-[8%] sm:top-[22%]" delay="-2s" />
        <Coin src="/tokens/cirbtc.png" className="left-[18%] top-[30%] hidden sm:block" delay="-4s" />
        <Bubble className="bottom-[118px] right-5 flex lg:hidden" delay="-1s" out />
        <Bubble className="left-[5%] top-[44%] hidden lg:flex" delay="-3s" />
        <Bubble className="right-[6%] top-[56%] hidden lg:flex" delay="-5s" out />
      </div>
    </div>
  )
}
