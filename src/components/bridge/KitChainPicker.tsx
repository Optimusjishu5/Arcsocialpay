'use client'

import { useMemo } from 'react'
import type { EvmChainDef } from '../../lib/circleKit'
import { useBridgeChains } from '../../lib/bridgeChains'
import { ChainPicker, ChainSelect, type ChainOption } from './ChainPicker'

/** Network picker for the networks Circle's bridge supports, with logos from LI.FI's chain list. */
export function KitChainPicker({ label, value, chains, onChange, disabled }: {
  label: string
  value: string
  chains: EvmChainDef[]
  onChange: (v: string) => void
  disabled?: boolean
}) {
  const { chains: logos } = useBridgeChains()
  const options = useMemo(() => {
    const list = chains.map((c) => ({
      key: String(c.chain), id: c.chainId, name: c.name, logoURI: logos.find((l) => l.id === c.chainId)?.logoURI,
    }))
    return list.length ? list : [{ key: value, id: 0, name: value }]
  }, [chains, logos, value])
  return <ChainPicker label={label} value={value} options={options} onChange={onChange} disabled={disabled} loading={chains.length === 0} />
}

/** The same networks as a pill, for the Bridge cards. */
export function KitChainSelect({ label, value, chains, onChange, disabled, extra }: {
  label: string
  value: string
  chains: EvmChainDef[]
  onChange: (v: string) => void
  disabled?: boolean
  /** Networks that are not in Circle's EVM list, such as Sui. */
  extra?: ChainOption[]
}) {
  const { chains: logos } = useBridgeChains()
  const options = useMemo(() => {
    const list = chains.map((c) => ({
      key: String(c.chain), id: c.chainId, name: c.name, logoURI: logos.find((l) => l.id === c.chainId)?.logoURI,
    }))
    const all = [...list, ...(extra ?? [])]
    return all.length ? all : [{ key: value, id: 0, name: value }]
  }, [chains, logos, value, extra])
  return <ChainSelect label={label} value={value} options={options} onChange={onChange} disabled={disabled} loading={chains.length === 0 && !(extra && extra.length)} />
}
