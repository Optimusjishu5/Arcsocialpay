import type { CSSProperties } from 'react'

// Cloud artwork for the landing Community and footer section. Decorative only (aria-hidden), light mode only.
// Same language as the hero: blue and white puffy clouds, navy inner outlines, an orange rim.

const ORANGE = '#E4572E'
const NAVY = '#14213D'

/** A dome: centre x, radius, and how tall it stands above the ground line (never more than 2 x radius). */
type Dome = readonly [cx: number, r: number, h: number]

const GROUND = 220

const BLUE: Dome[] = [
  [60, 70, 120], [150, 55, 90], [-10, 60, 110],
  [1380, 75, 130], [1290, 58, 95], [1210, 45, 70], [1450, 60, 110],
]
const WHITE: Dome[] = [
  [260, 50, 75], [340, 60, 95], [430, 45, 65], [520, 38, 50],
  [640, 40, 56], [720, 48, 70], [800, 40, 54],
  [900, 46, 64], [990, 55, 84], [1080, 50, 72], [1140, 38, 52],
]

const cy = ([, r, h]: Dome, ground: number) => ground - h + r

/** The cloud bank that rises from the footer's ground line. */
export function FooterBank() {
  const all = [...BLUE, ...WHITE]
  return (
    <svg viewBox={`0 0 1440 ${GROUND}`} preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false" className="h-full w-full">
      <defs>
        <linearGradient id="lpf-blue" gradientUnits="userSpaceOnUse" x1="0" y1="60" x2="0" y2={GROUND}>
          <stop offset="0" stopColor="#8DBDEB" />
          <stop offset="1" stopColor="#3F78BC" />
        </linearGradient>
      </defs>
      {all.map((d) => <circle key={`o${d[0]}`} cx={d[0]} cy={cy(d, GROUND)} r={d[1] + 4} fill={ORANGE} />)}
      {BLUE.map((d) => <circle key={`b${d[0]}`} cx={d[0]} cy={cy(d, GROUND)} r={d[1]} fill="url(#lpf-blue)" stroke={NAVY} strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
      {WHITE.map((d) => <circle key={`w${d[0]}`} cx={d[0]} cy={cy(d, GROUND)} r={d[1]} fill="#fff" stroke={NAVY} strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
    </svg>
  )
}

const MINI: Dome[] = [[40, 30, 50], [85, 40, 70], [135, 34, 58], [170, 26, 44]]

/** A small puffy cloud that drifts across the section. */
export function DriftCloud({ tone, className, dur, dx }: { tone: 'white' | 'blue'; className: string; dur: number; dx: number }) {
  const style = { '--dur': `${dur}s`, '--dx': `${dx}px` } as CSSProperties
  return (
    <span className={`lpf-drift absolute ${className}`} style={style}>
      <svg viewBox="0 0 200 90" aria-hidden focusable="false" className="h-auto w-full">
        {MINI.map((d) => <circle key={`o${d[0]}`} cx={d[0]} cy={cy(d, 90)} r={d[1] + 3} fill={ORANGE} />)}
        {MINI.map((d) => (
          <circle key={d[0]} cx={d[0]} cy={cy(d, 90)} r={d[1]} fill={tone === 'blue' ? '#7FB2E5' : '#fff'} stroke={NAVY} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
    </span>
  )
}

/** A hand-drawn cloud in thin orange line, matching the hero clouds. */
export function LineCloud({ className, dur, dx }: { className: string; dur: number; dx: number }) {
  const style = { '--dur': `${dur}s`, '--dx': `${dx}px` } as CSSProperties
  return (
    <span className={`lpf-drift absolute ${className}`} style={style}>
      <svg viewBox="0 0 240 110" fill="none" aria-hidden focusable="false" className="h-auto w-full">
        <path
          d="M34 94 C10 94 4 66 28 60 C24 38 52 24 72 40 C82 14 122 10 134 36 C150 22 184 30 186 54 C212 50 232 70 214 88 C208 95 198 95 190 94 Z"
          fill="#fff" fillOpacity=".7" stroke={ORANGE} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
        />
        <path d="M58 76 C66 66 80 66 88 74" stroke={ORANGE} strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  )
}
