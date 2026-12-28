'use client'

import '../swap/swap.css'

import { fetchCached } from '../../lib/dataCache'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createPublicClient, createWalletClient, custom, decodeFunctionData, erc20Abi, formatUnits, http, isAddress, parseUnits,
  type EIP1193Provider,
} from 'viem'
import { useAccount } from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import { AlertCircle, Check, Clock, ExternalLink, Layers, Loader2, Rocket, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '../ui/Button'
import { appStore } from '../../store/appStore'
import { kitErrorMessage, switchWalletChain, withAddChainFallback } from '../../lib/circleKit'
import {
  getDeliveryStatus, getRouteQuotes, validateRouteTxs, type DeliveryStatus, type ProviderResult, type RouteQuote, type RouteRequest,
} from '../../lib/routeProviders'
import { getChainUsdc, toViemBridgeChain, txUrl, useBridgeChains, type ChainUsdc } from '../../lib/bridgeChains'
import { ARC_CHAIN_ID } from '../../chains'
import { formatTokenAmount } from '../../lib/arcTokens'
import { ChainSelect } from './ChainPicker'
import { RecipientRow } from './BridgeParts'
import { AmountCard, FlipButton } from '../swap/SwapPanel'
import { GradientIcon, type Tone } from '../dashboard/ui'
import { TxReceipt } from '../ui/TxReceipt'
import { SwapFlowScreen } from '../swap/coin/SwapFlowScreen'
import { useBridgeFlow } from '../swap/coin/useBridgeFlow'
import { bridgeFlowData } from '../swap/coin/flowRows'
import { LogoTile } from '../ui/LogoTile'

const PROVIDER_STYLE: Record<string, { icon: LucideIcon; tone: Tone; logo: string }> = {
  Across: { icon: Zap, tone: 'teal', logo: '/routers/across.webp' },
  Relay: { icon: Rocket, tone: 'violet', logo: '/routers/relay.webp' },
  'LI.FI': { icon: Layers, tone: 'amber', logo: '/routers/lifi.webp' },
}

const QUOTE_MAX_AGE_MS = 60_000
const WARN_ABOVE_USD = 100
const POLL_MAX_MS = 15 * 60_000

type Phase = 'idle' | 'quoting' | 'sending' | 'tracking'

const fmtEta = (s?: number) => (s === undefined ? 'n/a' : s < 90 ? `~${Math.max(2, Math.round(s))} seconds` : `~${Math.round(s / 60)} min`)

/** LI.FI approvals must go to the same contract that runs the bridge. */
function checkLifiTxs(q: RouteQuote): string | null {
  if (q.provider !== 'LI.FI') return null
  const main = q.txs[q.txs.length - 1]
  for (const tx of q.txs) {
    if (!tx.approval) continue
    try {
      const { args } = decodeFunctionData({ abi: erc20Abi, data: tx.data })
      if ((args as readonly [string, bigint])[0].toLowerCase() !== main.to.toLowerCase()) return 'The LI.FI approval target does not match its bridge contract.'
    } catch {
      return 'LI.FI sent an approval this app cannot read.'
    }
  }
  return null
}

/**
 * One screen for the three open routers: LI.FI, Across and Relay. All three are asked for the same
 * USDC transfer, the best payout is chosen for you, and you can pick another route if you prefer it.
 * Works between every EVM network LI.FI knows; a router that cannot serve a pair shows why.
 */
export function RouteBridge() {
  const { address, isConnected, connector } = useAccount()
  const { chains, loading: chainsLoading, failed: chainsFailed } = useBridgeChains()
  const [fromKey, setFromKey] = useState('8453')
  const [toKey, setToKey] = useState(String(ARC_CHAIN_ID))
  const [amount, setAmount] = useState('')
  const [customRecipient, setCustomRecipient] = useState('')
  const [fromUsdc, setFromUsdc] = useState<ChainUsdc | null>(null)
  const [toUsdc, setToUsdc] = useState<ChainUsdc | null>(null)
  const [tokenError, setTokenError] = useState('')
  const [balance, setBalance] = useState<bigint | null>(null)
  const [toBalance, setToBalance] = useState<bigint | null>(null)
  const [gasBalance, setGasBalance] = useState<bigint | null>(null)
  const [results, setResults] = useState<ProviderResult[] | null>(null)
  const [picked, setPicked] = useState<RouteQuote | null>(null)
  const [reqUsed, setReqUsed] = useState<RouteRequest | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [stepLabel, setStepLabel] = useState('')
  const [sent, setSent] = useState<{ label: string; hash: string; url?: string }[]>([])
  const [delivery, setDelivery] = useState<DeliveryStatus | null>(null)
  const [error, setError] = useState('')
  const stopPoll = useRef(false)
  // Prices load by themselves; this remembers which request was already asked for so it is not repeated.
  const autoAsked = useRef('')
  const autoRuns = useRef(0)
  const manualPick = useRef(false)

  const fromChain = chains.find((c) => c.key === fromKey)
  const toChain = chains.find((c) => c.key === toKey)
  const recipient = customRecipient.trim()
  const busy = phase === 'quoting' || phase === 'sending'
  const inDec = fromUsdc?.decimals ?? 6
  const outDec = toUsdc?.decimals ?? 6

  useEffect(() => () => { stopPoll.current = true }, [])

  // USDC contract and decimals on each chosen network.
  useEffect(() => {
    let cancelled = false
    if (!fromChain || !toChain) return
    Promise.all([getChainUsdc(fromChain.id), getChainUsdc(toChain.id)])
      .then(([a, b]) => { if (!cancelled) { setFromUsdc(a); setToUsdc(b); setTokenError('') } })
      .catch((e) => { if (!cancelled) { setFromUsdc(null); setToUsdc(null); setTokenError(kitErrorMessage(e)) } })
    return () => { cancelled = true }
  }, [fromChain, toChain])

  // Source-chain USDC and gas balances, read from that chain's own RPC.
  useEffect(() => {
    if (!fromChain || !fromUsdc || !address) return
    let cancelled = false
    const client = createPublicClient({ chain: toViemBridgeChain(fromChain), transport: http(fromChain.rpcUrls[0]) })
    fetchCached(`bal:${fromChain.id}:${fromUsdc.address}:${address}`.toLowerCase(), () =>
      client.readContract({ address: fromUsdc.address, abi: erc20Abi, functionName: 'balanceOf', args: [address] }), { ttl: 6_000, retries: 1, force: phase !== 'idle' })
      .then((b) => { if (!cancelled) setBalance(b) }).catch(() => { if (!cancelled) setBalance(null) })
    client.getBalance({ address })
      .then((b) => { if (!cancelled) setGasBalance(b) }).catch(() => { if (!cancelled) setGasBalance(null) })
    return () => { cancelled = true }
  }, [fromChain, fromUsdc, address, phase])

  // The same USDC on the destination network, so the To card can show what you hold there.
  useEffect(() => {
    if (!toChain || !toUsdc || !address) return
    let cancelled = false
    const client = createPublicClient({ chain: toViemBridgeChain(toChain), transport: http(toChain.rpcUrls[0]) })
    fetchCached(`bal:${toChain.id}:${toUsdc.address}:${address}`.toLowerCase(), () =>
      client.readContract({ address: toUsdc.address, abi: erc20Abi, functionName: 'balanceOf', args: [address] }), { ttl: 6_000, retries: 1, force: phase !== 'idle' })
      .then((b) => { if (!cancelled) setToBalance(b) }).catch(() => { if (!cancelled) setToBalance(null) })
    return () => { cancelled = true }
  }, [toChain, toUsdc, address, phase])

  const amountRaw = useMemo(() => {
    if (!new RegExp(`^\\d+(\\.\\d{1,${inDec}})?$`).test(amount.trim())) return null
    const raw = parseUnits(amount.trim(), inDec)
    return raw > 0n ? raw : null
  }, [amount, inDec])

  const problem =
    fromKey === toKey ? 'Pick two different networks.'
    : tokenError ? tokenError
    : amount.trim() !== '' && amountRaw === null ? `Enter a valid amount (max ${inDec} decimals).`
    : amountRaw !== null && balance !== null && amountRaw > balance ? `Insufficient balance. You have ${formatUnits(balance, inDec)} USDC on ${fromChain?.name}.`
    : recipient !== '' && !isAddress(recipient) ? 'Recipient is not a valid address.'
    : ''
  const noGas = !!fromChain && fromChain.id !== ARC_CHAIN_ID && gasBalance === 0n
  const canQuote = isConnected && !!address && !!fromChain && !!toChain && !!fromUsdc && !!toUsdc && amountRaw !== null && !problem && !busy

  // Prices appear a moment after the details are filled in, without pressing anything. The button still refreshes them.
  const askKey = canQuote ? `${fromKey}|${toKey}|${amount.trim()}|${recipient}|${address}` : ''
  useEffect(() => {
    if (!askKey || autoAsked.current === askKey || autoRuns.current >= 12) return
    const t = setTimeout(() => { autoAsked.current = askKey; autoRuns.current += 1; void compare() }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askKey])

  function resetResults() { setResults(null); setPicked(null); setReqUsed(null); setError(''); manualPick.current = false }
  function pickFrom(k: string) { if (k === toKey) setToKey(fromKey); setFromKey(k); setBalance(null); setToBalance(null); resetResults() }
  function pickTo(k: string) { if (k === fromKey) setFromKey(toKey); setToKey(k); setBalance(null); setToBalance(null); resetResults() }
  function flip() { setFromKey(toKey); setToKey(fromKey); setBalance(null); setToBalance(null); resetResults() }

  async function compare() {
    if (!address || !fromChain || !toChain || !fromUsdc || !toUsdc || amountRaw === null) return
    setError(''); setResults(null); setPicked(null); setSent([]); setDelivery(null); setPhase('quoting')
    const req: RouteRequest = {
      fromChainId: fromChain.id, toChainId: toChain.id, fromToken: fromUsdc.address, toToken: toUsdc.address,
      amountRaw, user: address, recipient: (recipient || address) as `0x${string}`,
    }
    manualPick.current = false
    const arrived: ProviderResult[] = []
    const rank = (list: ProviderResult[]) => list.slice().sort((a, b) => Number((b.quote?.amountOut ?? -1n) - (a.quote?.amountOut ?? -1n)))
    // A quote that fails the safety checks is shown as unavailable, never offered.
    const checked = (r: ProviderResult): ProviderResult => {
      if (!r.quote) return r
      const bad = validateRouteTxs(r.quote, req) ?? checkLifiTxs(r.quote) ?? (r.quote.amountOut <= 0n ? `${r.provider} returned no output for this route.` : null)
      return bad ? { provider: r.provider, error: bad } : r
    }
    try {
      await getRouteQuotes(req, (one) => {
        arrived.push(checked(one))
        const ranked = rank(arrived)
        setReqUsed(req); setResults(ranked)
        // The best price so far is picked, unless the person already chose a route themselves.
        if (!manualPick.current) setPicked(ranked.find((r) => r.quote)?.quote ?? null)
      })
      if (!arrived.some((r) => r.quote)) setError('None of LI.FI, Across or Relay can serve this route right now. Try another pair or amount.')
    } catch (e) {
      setError(kitErrorMessage(e))
    } finally {
      setPhase('idle')
    }
  }

  async function execute() {
    if (!picked || !reqUsed || !fromChain || !toChain || !connector) return
    setError('')
    if (Date.now() - picked.fetchedAt > QUOTE_MAX_AGE_MS) return setError('This quote is more than a minute old. Refresh the quotes for a fresh price.')
    const bad = validateRouteTxs(picked, reqUsed) ?? checkLifiTxs(picked)
    if (bad) return setError(bad)
    setPhase('sending'); setSent([])
    try {
      const chain = toViemBridgeChain(fromChain)
      const raw = (await connector.getProvider()) as EIP1193Provider
      const provider = withAddChainFallback(raw, [chain])
      await switchWalletChain(provider, chain)
      const wallet = createWalletClient({ account: reqUsed.user, chain, transport: custom(provider) })
      // Receipts come through your wallet's own connection to the network.
      const reader = createPublicClient({ chain, transport: custom(provider) })
      // The contract that receives the funds must exist on the source chain.
      const code = await reader.getCode({ address: picked.txs[picked.txs.length - 1].to })
      if (!code || code === '0x') throw new Error('The bridge address has no contract on this network. Cancelled for your safety.')
      let lastHash = ''
      for (const tx of picked.txs) {
        setStepLabel(tx.label)
        const hash = await wallet.sendTransaction({ to: tx.to, data: tx.data, value: tx.value })
        setSent((p) => [...p, { label: tx.label, hash, url: txUrl(fromChain, hash) }])
        const receipt = await reader.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new Error(`${tx.label} failed onchain. Nothing further was sent.`)
        lastHash = hash
      }
      appStore.createPendingTxRecord({
        txHash: lastHash, chainId: fromChain.id, direction: 'sent', amount: amount.trim(),
        fromAddress: reqUsed.user, toAddress: reqUsed.recipient, kind: 'bridge', symbol: 'USDC',
        summary: `${amount.trim()} USDC from ${fromChain.name} to ${toChain.name} via ${picked.provider}`,
        statusPath: picked.status.relayEndpoint,
      })
      // The source leg is confirmed; the transfer is "Processing" until the destination leg is delivered.
      appStore.updateTxRecord(lastHash, { status: 'processing' })
      setPhase('tracking'); setDelivery('pending'); stopPoll.current = false
      // LI.FI's free request limit is small, so it is checked less often than the others.
      const every = picked.provider === 'LI.FI' ? 10_000 : 4_000
      const started = Date.now()
      while (!stopPoll.current && Date.now() - started < POLL_MAX_MS) {
        const s = await getDeliveryStatus(picked, reqUsed, lastHash)
        setDelivery(s)
        if (s === 'done') appStore.confirmTxRecord(lastHash)
        if (s === 'failed') appStore.failTxRecord(lastHash)
        if (s !== 'pending') break
        await new Promise((r) => setTimeout(r, every))
      }
    } catch (e) {
      setError(kitErrorMessage(e))
    } finally {
      setPhase('idle')
    }
  }

  // Coin screens around the transfer. They follow the real phases below: signing, sending, then waiting for delivery.
  const flow = useBridgeFlow(
    phase === 'sending' || phase === 'tracking',
    delivery === 'done' ? (sent[sent.length - 1]?.hash ?? '') : '',
    () => bridgeFlowData({
      from: fromChain?.name ?? 'the source network', to: toChain?.name ?? 'the destination network', amountIn: amount.trim(),
      amountOut: picked ? formatTokenAmount(picked.amountOut, outDec, 8) : amount.trim(),
      rows: [
        ...(picked ? [{ label: 'Route', value: picked.provider, icon: 'route' as const }] : []),
        ...(picked?.etaSeconds !== undefined ? [{ label: 'Estimated time', value: fmtEta(picked.etaSeconds), icon: 'rate' as const }] : []),
        ...(picked?.minOut !== undefined ? [{ label: 'Minimum received', value: `${formatTokenAmount(picked.minOut, outDec, 8)} USDC`, icon: 'min' as const }] : []),
      ],
    }),
  )

  if (!isConnected) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[40dvh] gap-4 px-6">
        <p className="text-base font-medium text-center" style={{ color: 'var(--muted)' }}>Connect your wallet to bridge USDC</p>
        <ConnectKitButton />
      </div>
    )
  }

  const best = results?.find((r) => r.quote)?.quote
  const nativeValue = picked?.txs.reduce((sum, t) => sum + t.value, 0n) ?? 0n
  const overWarn = amountRaw !== null && Number(formatUnits(amountRaw, inDec)) > WARN_ABOVE_USD

  const mainLabel =
    phase === 'sending' ? stepLabel || 'Confirm in your wallet...'
    : phase === 'tracking' ? 'Tracking your transfer...'
    : phase === 'quoting' && !picked ? 'Finding the best route...'
    : amountRaw === null ? 'Enter an amount'
    : fromKey === toKey ? 'Pick two different networks'
    : amountRaw !== null && balance !== null && amountRaw > balance ? 'Insufficient balance'
    : picked ? `Bridge ${amount.trim()} USDC with ${picked.provider}`
    : 'Find best route'
  const mainDisabled = busy || phase === 'tracking' || (picked ? !!problem : !canQuote)
  const receiveText = picked ? formatTokenAmount(picked.amountOut, outDec, 8) : ''
  const fmtBal = (b: bigint, dec: number) => `${formatTokenAmount(b, dec, 4)} USDC`
  if (flow.phase !== 'closed' && flow.frozen) {
    return (
      <SwapFlowScreen
        {...flow.frozen.data} copy={flow.frozen.copy} phase={flow.phase}
        status={phase === 'sending' ? stepLabel || 'Confirm in your wallet...' : `Waiting for ${toChain?.name ?? 'the destination network'} to receive the funds.`}
        receipt={<div className="space-y-2">{sent.map((h) => <TxReceipt key={h.hash} hash={h.hash} chainId={fromChain?.id} label={`${h.label} (${fromChain?.name ?? 'source chain'})`} explorerUrl={h.url} />)}</div>}
        canConfirm onBack={flow.close} onConfirm={flow.close} onDone={flow.close} onHide={flow.close}
      />
    )
  }


  return (
    <div className="space-y-3">
      <div className="swap-card rounded-[32px] p-3 space-y-3" data-tc="" style={{ boxShadow: '0 30px 60px -36px var(--tone-glow)' }}>
        <div>
          <AmountCard
            label="From" flipBelow
            value={amount}
            symbol="USDC"
            tokens={[]}
            onToken={() => undefined}
            pill={<ChainSelect label="From" value={fromKey} options={chains} loading={chainsLoading} disabled={busy} onChange={pickFrom} />}
            decimals={inDec}
            invalid={!!problem && amount.trim() !== ''}
            onChange={(v) => { setAmount(v); resetResults() }}
            balanceText={balance !== null ? fmtBal(balance, inDec) : undefined}
            onPct={balance !== null ? () => { setAmount(formatUnits(balance, inDec)); resetResults() } : undefined}
            pcts={[100]}
          />
          <FlipButton onFlip={flip} updown disabled={busy} />
          <AmountCard
            label="To" clearFlip
            value={receiveText}
            symbol="USDC"
            tokens={[]}
            onToken={() => undefined}
            pill={<ChainSelect label="To" value={toKey} options={chains} loading={chainsLoading} disabled={busy} onChange={pickTo} />}
            loading={phase === 'quoting' && !picked}
            balanceText={toBalance !== null ? fmtBal(toBalance, outDec) : undefined}
          />
        </div>
        {chainsFailed && <p className="px-2 text-xs" style={{ color: 'var(--danger)' }}>Could not load the full network list. Showing Arc only; reload to retry.</p>}

        <RecipientRow value={customRecipient} onChange={(v) => { setCustomRecipient(v); resetResults() }} />

        {problem && amount.trim() !== '' && <p className="px-2 text-xs" style={{ color: 'var(--danger)' }}>{problem}</p>}
        {noGas && <p className="px-2 text-xs" style={{ color: 'var(--danger)' }}>You have no {fromChain?.nativeSymbol} on {fromChain?.name} to pay network fees.</p>}
        {overWarn && <p className="px-2 text-xs" style={{ color: 'var(--danger)' }}>This is more than 100 USDC. Double-check the route before you confirm.</p>}

        <Button
          className="w-full !h-14 !rounded-full"
          size="lg"
          loading={phase === 'quoting' && !picked || phase === 'sending'}
          disabled={mainDisabled}
          onClick={() => void (picked ? execute() : compare())}
        >
          {mainLabel}
        </Button>
      </div>

      <p className="flex items-start justify-center gap-2 px-2 text-center text-xs" style={{ color: 'var(--muted)' }}>
        <AlertCircle size={13} className="mt-0.5 flex-shrink-0" aria-hidden />
        <span>Asks LI.FI, Across and Relay for the same USDC transfer and picks the best payout, between {chains.length || 'many'} EVM networks. Each router runs its own contracts and you are subject to its terms. Mainnet transfers move real funds and cannot be undone.</span>
      </p>

      {(results || phase === 'quoting') && (
        <div className="space-y-2">
          {(results ?? []).map((r) => {
            const q = r.quote
            const isPicked = !!q && picked?.provider === q.provider
            const style = PROVIDER_STYLE[r.provider]
            return (
              <button key={r.provider} type="button" disabled={!q || busy} onClick={() => { if (q) { manualPick.current = true; setPicked(q) } }} aria-pressed={isPicked}
                className="w-full text-left rounded-2xl p-4 transition-all disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                style={{ background: 'var(--surface)', border: `1.5px solid ${isPicked ? 'var(--tone-to)' : 'var(--border)'}`, opacity: q ? 1 : 0.6 }}>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-sm flex items-center gap-2.5 min-w-0" style={{ color: 'var(--ink)' }}>
                    {style.logo ? <LogoTile src={style.logo} size={32} /> : <GradientIcon icon={style.icon} tone={style.tone} size={32} />}
                    {r.provider}
                    {q && best && q.provider === best.provider && (
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--success-bg)', color: 'var(--success)' }}>Best rate</span>
                    )}
                  </span>
                  {q ? (
                    <span className="tabnum font-semibold flex-shrink-0" style={{ color: 'var(--ink)' }}>{formatUnits(q.amountOut, outDec)} USDC</span>
                  ) : (
                    <span className="text-xs flex-shrink-0" style={{ color: 'var(--muted)' }}>Unavailable</span>
                  )}
                </div>
                {q ? (
                  <p className="text-xs mt-1 flex flex-wrap items-center gap-x-1.5" style={{ color: 'var(--muted)' }}>
                    <Clock size={12} /> {fmtEta(q.etaSeconds)}
                    {q.minOut ? ` · minimum ${formatUnits(q.minOut, outDec)}` : ''}
                    {amountRaw !== null && inDec === outDec && q.amountOut <= amountRaw ? ` · cost ${formatUnits(amountRaw - q.amountOut, outDec)} USDC` : ''}
                  </p>
                ) : (
                  <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{r.error}</p>
                )}
              </button>
            )
          })}
          {phase === 'quoting' && (['Across', 'Relay', 'LI.FI'] as const).filter((p) => !results?.some((r) => r.provider === p)).map((p) => (
            <div key={`wait-${p}`} className="w-full flex items-center justify-between gap-3 rounded-2xl p-4" style={{ background: 'var(--surface)', border: '1.5px solid var(--border)' }} aria-busy="true">
              <span className="font-semibold text-sm flex items-center gap-2.5" style={{ color: 'var(--ink)' }}>
                <LogoTile src={PROVIDER_STYLE[p].logo} size={32} />
                {p}
              </span>
              <span className="h-5 w-24 rounded-lg animate-pulse" style={{ background: 'color-mix(in srgb, var(--tone-from) 22%, var(--surface-strong))' }} />
            </div>
          ))}
          {picked && nativeValue > 0n && (
            <p className="text-xs" style={{ color: 'var(--danger)' }}>
              This route also sends {formatUnits(nativeValue, fromChain?.nativeDecimals ?? 18)} {fromChain?.nativeSymbol} with the transaction.
            </p>
          )}
          {results && phase === 'idle' && (
            <button type="button" onClick={() => void compare()} disabled={!canQuote} className="text-xs underline disabled:opacity-50" style={{ color: 'var(--muted)' }}>Refresh quotes</button>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
          <AlertCircle size={16} className="flex-shrink-0 mt-0.5" /><span className="text-sm">{error}</span>
        </div>
      )}

      {(sent.length > 0 || delivery) && (
        <div className="rounded-2xl p-4 space-y-3" data-tc="">
          <h3 className="display font-semibold text-sm" style={{ color: 'var(--ink)' }}>Progress</h3>
          {sent.map((h) => (
            <Line key={h.hash} state="done" label={`${h.label} confirmed`}>
              {h.url && <a href={h.url} target="_blank" rel="noopener noreferrer" aria-label="View on explorer" style={{ color: 'var(--tone-text)' }}><ExternalLink size={13} /></a>}
            </Line>
          ))}
          {delivery === 'done' && sent.map((h) => (
            <TxReceipt key={`r-${h.hash}`} hash={h.hash} chainId={fromChain?.id} label={`${h.label} (${fromChain?.name ?? 'source chain'})`} explorerUrl={h.url} />
          ))}
          {delivery && (
            <Line state={delivery === 'done' ? 'done' : delivery === 'failed' ? 'bad' : 'wait'}
              label={delivery === 'done' ? `Delivered on ${toChain?.name}` : delivery === 'failed' ? 'The router reported a failure or refund. Check its status page.' : `Waiting for ${toChain?.name} to receive the funds...`} />
          )}
        </div>
      )}
    </div>
  )
}

function Line({ state, label, children }: { state: 'done' | 'wait' | 'bad'; label: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
        style={{ background: state === 'done' ? 'var(--success-bg)' : state === 'bad' ? 'var(--danger-bg)' : 'var(--surface-muted)', color: state === 'done' ? 'var(--success)' : state === 'bad' ? 'var(--danger)' : 'var(--muted)' }}>
        {state === 'done' ? <Check size={14} /> : state === 'bad' ? <AlertCircle size={14} /> : <Loader2 size={14} className="animate-spin" />}
      </span>
      <span className="flex-1" style={{ color: 'var(--ink)' }}>{label}</span>
      {children}
    </div>
  )
}
