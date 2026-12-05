import { ArrowDown } from 'lucide-react'
import { ARCH_LANES, type ArchNode } from '../diagrams'

/** Paths and the contract address are drawn in a code font. */
const CODE_LINE = /^(src\/[\w./-]+(, src\/[\w./-]+)*|0x[0-9a-fA-F]{4}\.\.\.[0-9a-fA-F]{4})$/

const LANE_TONE = ['device', 'services', 'arc'] as const

function Card({ node }: { node: ArchNode }) {
  return (
    <li className="arch-node" data-accent={node.accent ? 'true' : undefined}>
      <div className="flex items-center gap-3">
        <span className="int-tile arch-tile" aria-hidden><node.icon size={18} strokeWidth={2.2} /></span>
        <h4 className="display text-lg font-bold leading-snug" style={{ color: 'var(--int-ink)' }}>{node.title}</h4>
      </div>
      <ul className="mt-4 space-y-1.5">
        {node.lines.map((l) => (
          <li key={l} className={CODE_LINE.test(l) ? 'arch-code' : 'int-muted text-[0.95rem] leading-relaxed'}>{l}</li>
        ))}
      </ul>
    </li>
  )
}

function Connector({ text }: { text: string }) {
  return (
    <div className="arch-connector" aria-hidden>
      <span className="arch-rule" />
      <span className="arch-pill"><ArrowDown size={15} /> {text}</span>
      <span className="arch-rule" />
    </div>
  )
}

/** The three layers of SocialPay as stacked tinted lanes joined by labelled connectors. */
export function ArchitectureShowcase() {
  return (
    <div className="arch-shell" role="group" aria-label="SocialPay technical architecture">
      {ARCH_LANES.map((lane, i) => (
        <div key={lane.label}>
          <section className="arch-lane" data-tone={LANE_TONE[i]} aria-label={lane.label}>
            <p className="arch-label"><i aria-hidden /> {lane.label}</p>
            <ul className="mt-4 grid gap-4 lg:grid-cols-3">
              {lane.nodes.map((n) => <Card key={n.title} node={n} />)}
            </ul>
          </section>
          {lane.connector && <Connector text={lane.connector} />}
        </div>
      ))}
    </div>
  )
}
