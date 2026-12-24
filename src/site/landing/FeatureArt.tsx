// Small original illustrations for the three feature cards: thin orange outlines with soft sky-blue and
// navy accents. Decorative only (aria-hidden).

const O = '#E4572E'
const N = '#14213D'
const S = '#BFE0F7'

const line = { stroke: O, strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' } as const

export function PaymentsArt() {
  return (
    <svg viewBox="0 0 280 130" aria-hidden focusable="false" className="h-auto w-full">
      <circle cx="70" cy="70" r="34" fill={S} fillOpacity=".7" {...line} />
      <circle cx="70" cy="70" r="24" fill="none" {...line} strokeDasharray="3 5" />
      <path d="M62 70 H78 M70 62 V78" stroke={N} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="212" cy="70" r="34" fill="#fff" fillOpacity=".85" {...line} />
      <circle cx="212" cy="70" r="24" fill="none" {...line} strokeDasharray="3 5" />
      <path d="M204 72 L210 78 L222 63" stroke={N} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M112 54 C132 28 152 28 172 54" fill="none" {...line} />
      <path d="M164 46 L173 55 L161 58" fill="none" {...line} />
      <path d="M170 90 C150 112 130 112 110 90" fill="none" {...line} strokeOpacity=".5" strokeDasharray="2 6" />
    </svg>
  )
}

export function SocialArt() {
  return (
    <svg viewBox="0 0 280 130" aria-hidden focusable="false" className="h-auto w-full">
      <path d="M40 30 H140 a14 14 0 0 1 14 14 V70 a14 14 0 0 1 -14 14 H80 L58 102 V84 H54 a14 14 0 0 1 -14 -14 V44 a14 14 0 0 1 14 -14 Z" fill="#fff" fillOpacity=".9" {...line} />
      {[72, 92, 112].map((x) => <circle key={x} cx={x} cy="57" r="4" fill={O} fillOpacity=".7" />)}
      <path d="M232 52 H150 a14 14 0 0 0 -14 14 V90 a14 14 0 0 0 14 14 H200 L222 120 V104 H232 a14 14 0 0 0 14 -14 V66 a14 14 0 0 0 -14 -14 Z" fill={N} />
      <circle cx="170" cy="78" r="10" fill={S} />
      <path d="M190 74 H226 M190 84 H212" stroke="#fff" strokeOpacity=".75" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M236 22 c-6 -9 -18 -2 -10 7 l10 9 l10 -9 c8 -9 -4 -16 -10 -7 Z" fill="none" {...line} />
    </svg>
  )
}

export function SwapArt() {
  return (
    <svg viewBox="0 0 280 130" aria-hidden focusable="false" className="h-auto w-full">
      <circle cx="84" cy="48" r="26" fill={S} fillOpacity=".75" {...line} />
      <circle cx="84" cy="48" r="17" fill="none" {...line} strokeDasharray="3 5" />
      <circle cx="196" cy="48" r="26" fill="#fff" fillOpacity=".9" {...line} />
      <circle cx="196" cy="48" r="17" fill="none" {...line} strokeDasharray="3 5" />
      <path d="M118 38 H162 M154 31 L162 38 L154 45" stroke={N} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M162 58 H118 M126 51 L118 58 L126 65" stroke={N} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M24 122 C70 84 210 84 256 122" fill="none" {...line} />
      <path d="M24 122 H256" stroke={N} strokeOpacity=".35" strokeWidth="1.4" />
      {[70, 110, 140, 170, 210].map((x, i) => (
        <path key={x} d={`M${x} ${[104, 96, 94, 96, 104][i]} V122`} stroke={N} strokeOpacity=".4" strokeWidth="1.4" />
      ))}
    </svg>
  )
}
