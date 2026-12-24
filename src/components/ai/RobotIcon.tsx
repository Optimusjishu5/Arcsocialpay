// The SocialPay AI robot, drawn as inline SVG so the eyes can blink. The shapes are measured from the supplied
// icon (1024 px artboard): a rounded head outline, an antenna, two side ears and two pill eyes.

const INK = '#3b1fcf'
const STROKE = 42.5

interface Props {
  size?: number
  /** Blink the eyes (CSS animation, off for prefers-reduced-motion). */
  animated?: boolean
  className?: string
}

export function RobotIcon({ size = 24, animated = false, className }: Props) {
  const eye = animated ? 'ai-eye' : undefined
  return (
    <svg
      width={size}
      height={size}
      viewBox="162 161 700 700"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
      data-robot-icon=""
    >
      {/* antenna and head outline */}
      <g stroke={INK} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round">
        <line x1="511.5" y1="321.5" x2="511.5" y2="421" />
        <rect x="309" y="421" width="406" height="280" rx="50" />
      </g>
      {/* ears and eyes */}
      <g fill={INK}>
        <rect x="237" y="527" width="43" height="94" rx="21.5" />
        <rect x="744" y="527" width="43" height="94" rx="21.5" />
        <rect className={eye} x="414" y="527" width="43" height="70" rx="21.5" />
        <rect className={eye} x="566" y="527" width="43" height="70" rx="21.5" />
      </g>
    </svg>
  )
}
