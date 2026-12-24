import type { ReactNode } from 'react'

/** Title block shared by every app screen: a large quiet heading, an optional line, actions, and a small cloud drawing. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="app-page-head">
      <svg viewBox="0 0 240 110" fill="none" aria-hidden focusable="false" className="app-page-art">
        <path
          d="M34 94 C10 94 4 66 28 60 C24 38 52 24 72 40 C82 14 122 10 134 36 C150 22 184 30 186 54 C212 50 232 70 214 88 C208 95 198 95 190 94 Z"
          fill="#fff" fillOpacity=".7" stroke="#E4572E" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
        />
        <circle cx="196" cy="30" r="14" fill="#BFE0F7" stroke="#E4572E" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative min-w-0">
        <h1 className="display app-page-title">{title}</h1>
        {subtitle && <p className="app-page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="relative flex flex-shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}
