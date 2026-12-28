'use client'

import '../swap/swap.css'

import { fetchCached } from '../../lib/dataCache'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { createPublicClient, erc20Abi, formatUnits, http, isAddress, parseUnits } from 'viem'
import { useAccount } from 'wagmi'
import { appStore } from '../../store/appStore'
import { ConnectKitButton } from 'connectkit'
import { AlertCircle, Check, ExternalLink, Loader2 } from 'lucide-react'
import type { AppKit } from '@circle-fin/app-kit'
import { Button } from '../ui/Button'
import {
  createWalletAdapter, getKit, getMainnetBridgeChains, kitErrorMessage, switchWalletChain, toViemChain,
  type EvmChainDef,
} from '../../lib/circleKit'
import { ARC_CHAIN_ID } from '../../chains'
import { formatTokenAmount } from '../../lib/arcTokens'
import { KitChainSelect } from './KitChainPicker'
import { RecipientRow } from './BridgeParts'
import { AmountCard, FlipButton } from '../swap/SwapPanel'
import { parseUsdc } from '@/onchain-money'
import { TxReceipt } from '../ui/TxReceipt'
import { SwapFlowScreen } from '../swap/coin/SwapFlowScreen'
import { useBridgeFlow } from '../swap/coin/useBridgeFlow'
import { bridgeFlowData } from '../swap/coin/flowRows'
import { isSuiRouteEnabled } from '../../lib/featureFlags'

// The Arc to Sui route and its Sui wallet stack load only when the route is switched on and chosen.
const SuiProvider = lazy(() => import('./SuiProvider'))
const ArcToSuiFlow = lazy(() => import('./ArcToSuiFlow'))
const SUI_OPTION = [{ key: 'Sui', id: 0, name: 'Sui', logoURI: '/chains/sui.webp' }]

type Kit = AppKit
type BridgeResult = Awaited<ReturnType<Kit['bridge']>>
type Adapter = Awaited<ReturnType<typeof createWalletAdapter>>['adapter']

interface Quote {
  gas: { label: string; value: string }[]
  fees: { label: string; value: string }[]
  /** USDC taken from the amount by Circle (fast-transfer fee plus the destination mint fee). Null when a fee could not be read. */
  feeRaw: bigint | null
}

// Fast transfer: Circle fronts the USDC on the destination chain, so the transfer finishes in seconds
// instead of waiting for source-chain finality. The fee is taken from the amount that arrives.
const BRIDGE_CONFIG = { transferSpeed: 'FAST' } as const

/** Sum of the USDC fees in an estimate, in 6-decimal units. Null if any fee is missing or unreadable. */
function usdcFeesRaw(fees: { amount: string | null; token: string }[]): bigint | null {
  let total = 0n
  for (const f of fees) {
    if (!f.amount) return null
    if (f.token !== 'USDC') continue
    try { total += parseUnits(f.amount, 6) } catch { return null }
  }
  return total
}

type StepName = 'approve' | 'burn' | 'fetchAttestation' | 'mint'
const STEP_LABEL: Record<StepName, string> = {
  approve: 'Approve USDC',
  burn: 'Burn on source chain',
  fetchAttestation: 'Wait for Circle attestation',
  mint: 'Mint on destination chain',
}
const STEPS: StepName[] = ['approve', 'burn', 'fetchAttestation', 'mint']
const WARN_ABOVE_RAW = 100_000_000n // 100 USDC

export function CctpBridge() {
  const { address, isConnected, connector } = useAccount()
  const [chains, setChains] = useState<EvmChainDef[]>([])
  const [from, setFrom] = useState('Arc')
  const [to, setTo] = useState('Base')
  const [amount, setAmount] = useState('')
  const [customRecipient, setCustomRecipient] = useState('')
  const [balance, setBalance] = useState<bigint | null>(null)
  const [toBalance, setToBalance] = useState<bigint | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [reviewedKey, setReviewedKey] = useState('')
  const [busy, setBusy] = useState<'quote' | 'bridge' | 'retry' | null>(null)
  const [done, setDone] = useState<Set<StepName>>(new Set())
  const [result, setResult] = useState<BridgeResult | null>(null)
  const [error, setError] = useState('')
  const adapterRef = useRef<Adapter | null>(null)
  // Off for everyone unless NEXT_PUBLIC_ARC_SUI_ROUTE allows it (see lib/featureFlags.ts).
  const [suiOn] = useState(() => isSuiRouteEnabled())
  const [suiReceive, setSuiReceive] = useState<bigint | null>(null)

  useEffect(() => {
    let cancelled = false
    getMainnetBridgeChains()
      .then((list) => {
        if (cancelled) return
        setChains(list)
        const names = list.map((c) => c.chain as string)
        setFrom((f) => (names.includes(f) ? f : names[0] ?? f))
        setTo((t) => (names.includes(t) && t !== 'Arc' ? t : names.find((n) => n !== 'Arc') ?? t))
      })
      .catch(() => setError('Could not load the list of supported chains.'))
    return () => { cancelled = true }
  }, [])

  // Picking the network that is already on the other side flips the two instead of erroring.
  function pickFrom(v: string) {
    if (v === to) setTo(from)
    setFrom(v); setQuote(null); setBalance(null); setToBalance(null)
  }
  function pickTo(v: string) {
    if (v === from) setFrom(to)
    setTo(v); setQuote(null); setToBalance(null)
    if (v === from) setBalance(null)
  }
  function flip() {
    setFrom(to); setTo(from); setQuote(null); setBalance(null); setToBalance(null)
  }

  const fromDef = chains.find((c) => String(c.chain) === from)
  const toDef = chains.find((c) => String(c.chain) === to)
  const recipient = customRecipient.trim()
  const key = `${from}|${to}|${amount.trim()}|${recipient}|${address ?? ''}`
  const quoteFresh = quote !== null && reviewedKey === key
  const suiRoute = suiOn && from === 'Arc' && to === 'Sui'
  const suiUnsupported = suiOn && (from === 'Sui' || to === 'Sui') && !suiRoute

  // Source-chain USDC balance, read straight from that chain's RPC.
  useEffect(() => {
    if (!fromDef || !address || !fromDef.usdcAddress) return
    let cancelled = false
    const client = createPublicClient({ chain: toViemChain(fromDef), transport: http() })
    // Read through the shared cache: the saved balance is reused for a few seconds and identical reads share one call.
    fetchCached(`bal:${fromDef.chain}:${fromDef.usdcAddress}:${address}`.toLowerCase(), () =>
      client.readContract({ address: fromDef.usdcAddress as `0x${string}`, abi: erc20Abi, functionName: 'balanceOf', args: [address] }), { ttl: 6_000, retries: 1, force: result !== null })
      .then((b) => { if (!cancelled) setBalance(b) })
      .catch(() => { if (!cancelled) setBalance(null) })
    return () => { cancelled = true }
  }, [fromDef, address, result])

  // The same USDC on the destination network, so the To card can show what you hold there.
  useEffect(() => {
    if (!toDef || !address || !toDef.usdcAddress) return
    let cancelled = false
    const client = createPublicClient({ chain: toViemChain(toDef), transport: http() })
    fetchCached(`bal:${toDef.chain}:${toDef.usdcAddress}:${address}`.toLowerCase(), () =>
      client.readContract({ address: toDef.usdcAddress as `0x${string}`, abi: erc20Abi, functionName: 'balanceOf', args: [address] }), { ttl: 6_000, retries: 1, force: result !== null })
      .then((b) => { if (!cancelled) setToBalance(b) })
      .catch(() => { if (!cancelled) setToBalance(null) })
    return () => { cancelled = true }
  }, [toDef, address, result])

  const amountRaw = useMemo(() => {
    if (!/^\d+(\.\d{1,6})?$/.test(amount.trim())) return null
    const raw = parseUsdc(amount.trim())
    return raw > 0n ? raw : null
  }, [amount])

  const problem =
    from === to ? 'Pick two different chains.'
    : amount.trim() !== '' && amountRaw === null ? 'Enter a valid amount (max 6 decimals).'
    : amountRaw !== null && balance !== null && amountRaw > balance ? `Insufficient balance. You have ${formatUnits(balance, 6)} USDC on ${from}.`
    : recipient !== '' && !isAddress(recipient) ? 'Recipient is not a valid address.'
    : ''
  const canReview = isConnected && !!connector && !!fromDef && !!toDef && amountRaw !== null && !problem

  async function review() {
    if (!connector || !fromDef || !toDef || amountRaw === null) return
    setError(''); setQuote(null); setBusy('quote')
    try {
      const kit = await getKit()
      const { adapter } = await createWalletAdapter(connector, [toViemChain(fromDef), toViemChain(toDef)])
      const est = await kit.estimateBridge({
        from: { adapter, chain: fromDef },
        to: { adapter, chain: toDef, useForwarder: true, ...(recipient ? { recipientAddress: recipient } : {}) },
        amount: amount.trim(),
        config: BRIDGE_CONFIG,
      })
      const feeRaw = usdcFeesRaw(est.fees ?? [])
      if (feeRaw !== null && amountRaw >= 0n && feeRaw >= amountRaw) {
        setError(`The amount is too small. Fees are ${formatUnits(feeRaw, 6)} USDC, so nothing would arrive. Try a larger amount.`)
        return
      }
      setQuote({
        feeRaw,
        gas: est.gasFees.map((g) => ({ label: `${g.name} gas (${g.blockchain})`, value: g.fees ? `${g.fees.fee} ${g.token}` : 'unavailable' })),
        fees: (est.fees ?? []).map((f) => ({ label: f.type, value: f.amount ? `${f.amount} ${f.token}` : 'unavailable' })),
      })
      setReviewedKey(key)
    } catch (e) {
      setError(kitErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function run(mode: 'bridge' | 'retry') {
    if (!connector || !fromDef || !toDef || !quoteFresh) return
    setError(''); setBusy(mode)
    if (mode === 'bridge') { setDone(new Set()); setResult(null) }
    let kit: Kit | null = null
    let handlers: (readonly [StepName, () => void])[] = []
    try {
      kit = await getKit()
      const activeKit = kit
      handlers = STEPS.map((name) => {
        const fn = () => setDone((prev) => new Set(prev).add(name))
        activeKit.on(`bridge.${name}` as 'bridge.burn', fn)
        return [name, fn] as const
      })
      const chainList = [toViemChain(fromDef), toViemChain(toDef)]
      const { adapter, provider } = await createWalletAdapter(connector, chainList)
      adapterRef.current = adapter
      // Start from the source chain so the burn is signed there.
      await switchWalletChain(provider, chainList[0])
      const res = mode === 'retry' && result
        ? await kit.retryBridge(result, { from: adapter, to: adapter })
        : await kit.bridge({
            from: { adapter, chain: fromDef },
            to: { adapter, chain: toDef, useForwarder: true, ...(recipient ? { recipientAddress: recipient } : {}) },
            amount: amount.trim(),
            config: BRIDGE_CONFIG,
          })
      setResult(res)
      const burnHash = res.steps.find((st) => st.name === 'burn')?.txHash
      if (burnHash && address) {
        // Recorded as soon as the source transaction exists; confirmed only when the whole transfer succeeds.
        appStore.createPendingTxRecord({
          txHash: burnHash, chainId: fromDef.chainId, direction: 'sent', amount: amount.trim(),
          fromAddress: address, toAddress: address, kind: 'bridge', symbol: 'USDC',
          summary: `${amount.trim()} USDC from ${fromDef.name} to ${toDef.name} via Circle`,
        })
        // Burned on the source chain; "Processing" until the mint on the destination chain is done.
        if (res.state === 'success') appStore.confirmTxRecord(burnHash)
        else appStore.updateTxRecord(burnHash, { status: 'processing' })
      }
      if (res.state === 'error') {
        const failed = res.steps.find((s) => s.state === 'error')
        setError(`Transfer stopped at "${failed?.name ?? 'a step'}". Nothing is lost: resume it below.`)
      }
    } catch (e) {
      setError(kitErrorMessage(e))
    } finally {
      const finishedKit = kit
      if (finishedKit) handlers.forEach(([name, fn]) => finishedKit.off(`bridge.${name}` as 'bridge.burn', fn))
      setBusy(null)
    }
  }

  // Coin screens around the transfer. They follow the real steps of the transfer below.
  const burnHash = result?.steps.find((st) => st.name === 'burn')?.txHash ?? ''
  const flow = useBridgeFlow(
    busy === 'bridge' || busy === 'retry',
    result?.state === 'success' ? (burnHash || 'done') : '',
    () => bridgeFlowData({
      from, to, amountIn: amount.trim(),
      amountOut: quote && quote.feeRaw !== null && amountRaw !== null ? formatTokenAmount(amountRaw - quote.feeRaw, 6, 6) : amount.trim(),
      rows: [
        { label: 'Route', value: 'Circle CCTP, fast transfer', icon: 'route' },
        ...(quote?.fees ?? []).map((f) => ({ label: f.label, value: f.value, icon: 'fee' as const })),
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

  const succeeded = result?.state === 'success'
  const failed = result?.state === 'error'

  const receiveRaw = quoteFresh && quote && quote.feeRaw !== null && amountRaw !== null ? amountRaw - quote.feeRaw : null
  const fmtBal = (b: bigint) => `${formatTokenAmount(b, 6, 4)} USDC`
  const overBalance = amountRaw !== null && balance !== null && amountRaw > balance
  const mainLabel =
    failed ? 'Resume transfer'
    : succeeded ? 'Bridge again'
    : busy === 'bridge' ? 'Confirm in your wallet...'
    : busy === 'quote' ? 'Checking fees...'
    : amountRaw === null ? 'Enter an amount'
    : from === to ? 'Pick two different networks'
    : overBalance ? 'Insufficient balance'
    : quoteFresh ? `Bridge ${amount.trim()} USDC to ${to}`
    : 'Review transfer'
  const mainDisabled = failed || succeeded ? false : busy !== null || !canReview
  const onMain = () => {
    if (failed) { void run('retry'); return }
    if (succeeded) { setResult(null); setDone(new Set()); setQuote(null); setAmount(''); return }
    if (quoteFresh) { void run('bridge'); return }
    void review()
  }

  if (flow.phase !== 'closed' && flow.frozen) {
    const nextStep = STEPS.find((n) => !done.has(n) && result?.steps.find((x) => x.name === n)?.state !== 'success')
    return (
      <SwapFlowScreen
        {...flow.frozen.data} copy={flow.frozen.copy} phase={flow.phase}
        status={done.size === 0 && busy === 'bridge' ? 'Confirm in your wallet...' : nextStep ? `${STEP_LABEL[nextStep]}...` : undefined}
        receipt={(
          <div className="space-y-2">
            {(['burn', 'mint'] as const).map((name) => {
              const st = result?.steps.find((x) => x.name === name)
              const def = name === 'burn' ? fromDef : toDef
              return st?.txHash ? <TxReceipt key={name} hash={st.txHash} chainId={def?.chainId} label={name === 'burn' ? `Burn on ${from}` : `Mint on ${to}`} explorerUrl={st.explorerUrl} /> : null
            })}
          </div>
        )}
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
            pill={<KitChainSelect label="From" value={from} chains={chains} onChange={pickFrom} disabled={busy !== null} extra={suiOn ? SUI_OPTION : undefined} />}
            decimals={6}
            invalid={!!problem && amount.trim() !== ''}
            onChange={(v) => { setAmount(v); setQuote(null) }}
            balanceText={balance !== null ? fmtBal(balance) : undefined}
            onPct={balance !== null ? () => { setAmount(formatUnits(balance, 6)); setQuote(null) } : undefined}
            pcts={[100]}
          />
          <FlipButton onFlip={flip} updown disabled={busy !== null || chains.length === 0} />
          <AmountCard
            label="To" clearFlip
            value={suiRoute ? (suiReceive !== null && suiReceive > 0n ? formatTokenAmount(suiReceive, 6, 6) : '') : receiveRaw !== null && receiveRaw > 0n ? formatTokenAmount(receiveRaw, 6, 6) : ''}
            symbol="USDC"
            tokens={[]}
            onToken={() => undefined}
            pill={<KitChainSelect label="To" value={to} chains={chains} onChange={pickTo} disabled={busy !== null} extra={suiOn ? SUI_OPTION : undefined} />}
            loading={busy === 'quote'}
            balanceText={toBalance !== null ? fmtBal(toBalance) : undefined}
          />
        </div>

        {suiRoute ? (
          <Suspense fallback={<p className="px-2 py-3 text-sm" style={{ color: 'var(--muted)' }}>Loading the Sui route...</p>}>
            <SuiProvider>
              <ArcToSuiFlow
                amount={amount}
                amountRaw={amountRaw}
                arcBalance={balance}
                onReceive={setSuiReceive}
                onDone={() => { setAmount(''); setSuiReceive(null) }}
              />
            </SuiProvider>
          </Suspense>
        ) : suiUnsupported ? (
          <>
            <p className="px-2 text-sm" style={{ color: 'var(--muted)' }}>Only Arc to Sui is available right now. Choose Arc as the source and Sui as the destination.</p>
            <Button className="w-full !h-14 !rounded-full" size="lg" disabled>Sui to Arc is not available yet</Button>
          </>
        ) : (
          <>
          <RecipientRow value={customRecipient} onChange={(v) => { setCustomRecipient(v); setQuote(null) }} />

          {problem && amount.trim() !== '' && <p className="px-2 text-xs" style={{ color: 'var(--danger)' }}>{problem}</p>}
          {amountRaw !== null && amountRaw > WARN_ABOVE_RAW && (
            <p className="px-2 text-xs" style={{ color: 'var(--danger)' }}>This is more than 100 USDC. Double-check the route before you confirm.</p>
          )}

          {quoteFresh && quote && (
            <div className="rounded-2xl p-3 space-y-1.5 text-xs" data-tp="">
              <p className="font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Estimated costs</p>
              {[...quote.fees, ...quote.gas].map((r, i) => (
                <div key={i} className="flex justify-between gap-3">
                  <span style={{ color: 'var(--ink-2)' }}>{r.label}</span><span className="tabnum" style={{ color: 'var(--ink)' }}>{r.value}</span>
                </div>
              ))}
              {receiveRaw !== null && (
                <div className="flex justify-between gap-3 pt-1.5 font-semibold" style={{ borderTop: '1px solid var(--border)' }}>
                  <span style={{ color: 'var(--ink)' }}>You receive on {to}</span>
                  <span className="tabnum" style={{ color: 'var(--ink)' }}>{formatUnits(receiveRaw, 6)} USDC</span>
                </div>
              )}
              <p style={{ color: 'var(--subtle)' }}>Fast transfer, usually done in under a minute. Estimates can change before the transfer runs.</p>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" /><span className="text-sm">{error}</span>
            </div>
          )}

          <Button
            className="w-full !h-14 !rounded-full"
            size="lg"
            variant={succeeded ? 'secondary' : 'primary'}
            loading={busy === 'quote' || busy === 'bridge' || busy === 'retry'}
            disabled={mainDisabled}
            onClick={onMain}
          >
            {mainLabel}
          </Button>
          {fromDef && fromDef.chainId !== ARC_CHAIN_ID && toDef?.chainId !== ARC_CHAIN_ID && (
            <p className="px-2 text-xs" style={{ color: 'var(--subtle)' }}>Tip: SocialPay payments run on Arc. Bridge to Arc to use your USDC here.</p>
          )}
          </>
        )}
      </div>

      <p className="flex items-start justify-center gap-2 px-2 text-center text-xs" style={{ color: 'var(--muted)' }}>
        <AlertCircle size={13} className="mt-0.5 flex-shrink-0" aria-hidden />
        <span>Mainnet bridging moves real funds and cannot be undone. Start with a small amount. Circle's transfer service completes the mint on the destination chain for a fee shown before you confirm.</span>
      </p>

      {(busy === 'bridge' || busy === 'retry' || result) && (
        <div className="rounded-2xl p-4 space-y-3" data-tc="">
          <h3 className="display font-semibold text-sm" style={{ color: 'var(--ink)' }}>Progress</h3>
          {STEPS.map((s) => {
            const step = result?.steps.find((x) => x.name === s)
            const ok = done.has(s) || step?.state === 'success'
            const bad = step?.state === 'error'
            return (
              <div key={s} className="flex items-center gap-3 text-sm">
                <span className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: ok ? 'var(--success-bg)' : bad ? 'var(--danger-bg)' : 'var(--surface-muted)', color: ok ? 'var(--success)' : bad ? 'var(--danger)' : 'var(--muted)' }}>
                  {ok ? <Check size={14} /> : bad ? <AlertCircle size={14} /> : busy ? <Loader2 size={14} className="animate-spin" /> : null}
                </span>
                <span className="flex-1" style={{ color: 'var(--ink)' }}>{STEP_LABEL[s]}</span>
                {step?.explorerUrl && (
                  <a href={step.explorerUrl} target="_blank" rel="noopener noreferrer" aria-label={`${STEP_LABEL[s]} on explorer`} style={{ color: 'var(--tone-text)' }}>
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            )
          })}
          {succeeded && (
            <div className="space-y-2">
              <p className="text-sm font-semibold" style={{ color: 'var(--success)' }}>Bridge successful. The source transaction is confirmed and USDC arrived on {to}.</p>
              {(['burn', 'mint'] as const).map((name) => {
                const st = result?.steps.find((x) => x.name === name)
                const def = name === 'burn' ? fromDef : toDef
                return st?.txHash ? (
                  <TxReceipt key={name} hash={st.txHash} chainId={def?.chainId} label={name === 'burn' ? `Burn on ${from}` : `Mint on ${to}`} explorerUrl={st.explorerUrl} />
                ) : null
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
