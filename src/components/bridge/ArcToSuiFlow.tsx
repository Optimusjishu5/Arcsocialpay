'use client'

// The Arc to Sui transfer: approve and burn on Arc with the Arc wallet, wait for Circle's attestation, then mint on Sui
// with the Sui wallet. A burn is saved the moment its hash exists, so an interrupted transfer resumes at the mint and never
// burns twice. Every transaction is simulated before the wallet is asked to sign.

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { AlertCircle, Check, ExternalLink, Loader2 } from 'lucide-react'
import { useAccount, usePublicClient, useSwitchChain, useWriteContract } from 'wagmi'
import { useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react'
import { formatUnits, type Address, type Hex } from 'viem'
import { Button } from '../ui/Button'
import { appStore } from '../../store/appStore'
import { ARC_CHAIN_ID } from '../../chains'
import { SwapFlowScreen } from '../swap/coin/SwapFlowScreen'
import { useBridgeFlow } from '../swap/coin/useBridgeFlow'
import { bridgeFlowData } from '../swap/coin/flowRows'
import { fetchCached } from '../../lib/dataCache'
import {
  burnArgs, checkArcSide, erc20Abi, fetchStandardFeeBps, maxFeeFor, needsApproval, simulateApprove, simulateBurn,
  tokenMessengerV2Abi, waitForAttestation,
} from '../../lib/arcToSui'
import { arcExplorerTx, ARC_CCTP, irisMessageUrl, MIN_SUI_FOR_MINT, suiExplorerTx } from '../../lib/suiCctp'
import { buildMintTransaction, createSuiClient, formatSui, hasEnoughSui, mintErrorMessage, simulateMint, suiBalance } from '../../lib/suiMint'
import { browserStorage, forget, markBurned, markMinted, saveBurn, unfinishedFor, type SuiTransfer } from '../../lib/suiTransferStore'
import { onSuiMainnet, shortAddr, SuiWalletPanel } from './SuiWalletPanel'

type StepId = 'check' | 'approve' | 'burn' | 'attest' | 'mint'
type StepState = 'idle' | 'active' | 'done' | 'error'
const LABEL: Record<StepId, string> = {
  check: 'Check wallets, balance and SUI gas',
  approve: 'Approve USDC on Arc',
  burn: 'Burn USDC on Arc',
  attest: "Wait for Circle's attestation",
  mint: 'Mint USDC on Sui',
}
const ORDER: StepId[] = ['check', 'approve', 'burn', 'attest', 'mint']
const fresh = (): Record<StepId, StepState> => ({ check: 'idle', approve: 'idle', burn: 'idle', attest: 'idle', mint: 'idle' })
const errText = (e: unknown) => (e instanceof Error ? e.message.split('\n')[0] : 'Something went wrong.')

export default function ArcToSuiFlow({ amount, amountRaw, arcBalance, onReceive, onDone }: {
  amount: string
  amountRaw: bigint | null
  arcBalance: bigint | null
  onReceive: (raw: bigint | null) => void
  onDone: () => void
}) {
  const { address, chainId } = useAccount()
  const publicClient = usePublicClient({ chainId: ARC_CHAIN_ID })
  const { writeContractAsync } = useWriteContract()
  const { switchChainAsync } = useSwitchChain()
  const dAppKit = useDAppKit()
  const sui = useWalletConnection()
  const suiClient = useMemo(() => createSuiClient(), [])

  const suiAddress = sui.isConnected ? sui.account.address : null
  const suiMainnet = sui.isConnected && onSuiMainnet(sui.account.chains)
  const [gasRead, setGasRead] = useState<{ addr: string; value: bigint | null } | null>(null)
  // undefined while the first read for the connected address is still running.
  const suiGas: bigint | null | undefined = suiAddress && gasRead?.addr === suiAddress ? gasRead.value : undefined
  const [feeBps, setFeeBps] = useState<number | null>(null)
  const [steps, setSteps] = useState(fresh)
  const [links, setLinks] = useState<{ approve?: string; burn?: string; mint?: string }>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [waited, setWaited] = useState(0)
  const [finished, setFinished] = useState(false)
  const [storeTick, bumpStore] = useReducer((n: number) => n + 1, 0)
  const saved: SuiTransfer | null = useMemo(() => {
    const storage = browserStorage()
    return storage && address ? unfinishedFor(storage, address) : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, finished, storeTick])
  const abort = useRef<AbortController | null>(null)

  const setStep = useCallback((id: StepId, s: StepState) => setSteps((p) => ({ ...p, [id]: s })), [])

  // The SUI balance of the connected Sui wallet, refreshed while it is open.
  useEffect(() => {
    if (!suiAddress) return
    let alive = true
    const read = () => { void suiBalance(suiClient, suiAddress).then((b) => { if (alive) setGasRead({ addr: suiAddress, value: b }) }) }
    read()
    const t = setInterval(read, 15_000)
    return () => { alive = false; clearInterval(t) }
  }, [suiAddress, suiClient])

  // Circle's published fee for a Standard Transfer from Arc to Sui.
  useEffect(() => {
    let alive = true
    fetchCached('cctp:fee:26:8', () => fetchStandardFeeBps(), { ttl: 60_000, retries: 2 })
      .then((b) => { if (alive) setFeeBps(b) })
      .catch(() => { if (alive) setFeeBps(null) })
    return () => { alive = false }
  }, [])

  const maxFee = amountRaw !== null && feeBps !== null ? maxFeeFor(amountRaw, feeBps) : null
  useEffect(() => { onReceive(amountRaw !== null && maxFee !== null && maxFee < amountRaw ? amountRaw - maxFee : null) }, [amountRaw, maxFee, onReceive])
  useEffect(() => () => abort.current?.abort(), [])

  const onArc = chainId === ARC_CHAIN_ID
  const overBalance = amountRaw !== null && arcBalance !== null && amountRaw > arcBalance
  const gasOk = hasEnoughSui(suiGas ?? null)

  /** Why the button is not ready, in the order a person would fix it. */
  const blocker =
    saved ? 'Finish your unfinished transfer first'
    : amountRaw === null ? 'Enter an amount'
    : !address ? 'Connect your Arc wallet'
    : !suiAddress ? 'Connect your Sui wallet'
    : !suiMainnet ? 'Switch your Sui wallet to Mainnet'
    : overBalance ? 'Insufficient balance'
    : feeBps === null ? "Loading Circle's fee..."
    : maxFee !== null && amountRaw !== null && maxFee >= amountRaw ? 'Amount is too small for the fee'
    : suiGas === undefined ? 'Checking your SUI balance...'
    : !gasOk ? `Add at least ${formatSui(MIN_SUI_FOR_MINT)} SUI for gas`
    : !confirmed ? 'Confirm the Sui address'
    : ''

  async function mintPhase(t: SuiTransfer) {
    const controller = new AbortController()
    abort.current = controller
    setStep('attest', 'active')
    const att = await waitForAttestation(t.burnTxHash, { signal: controller.signal, onTick: setWaited })
    setStep('attest', 'done')

    setStep('mint', 'active')
    if (!suiAddress || !suiMainnet) throw new Error('Connect your Sui wallet on Mainnet to finish the mint.')
    const gas = await suiBalance(suiClient, suiAddress)
    if (!hasEnoughSui(gas)) throw new Error(`Add at least ${formatSui(MIN_SUI_FOR_MINT)} SUI to your Sui wallet to pay for the mint, then resume.`)
    const tx = buildMintTransaction({ message: att.message, attestation: att.attestation, sender: suiAddress })
    const sim = await simulateMint(suiClient, tx)
    if (!sim.ok) throw new Error(sim.error ?? 'The mint did not pass Sui\'s simulation.')
    const res = await dAppKit.signAndExecuteTransaction({ transaction: tx })
    if (res.$kind !== 'Transaction') throw new Error(mintErrorMessage(res.FailedTransaction?.status?.error ?? 'The mint failed on Sui.'))
    const digest = res.Transaction.digest
    const storage = browserStorage()
    if (storage) markMinted(storage, t.burnTxHash, digest)
    appStore.confirmTxRecord(t.burnTxHash)
    setLinks((p) => ({ ...p, mint: suiExplorerTx(digest) }))
    setStep('mint', 'done')
    setFinished(true)
  }

  async function start() {
    if (!address || !suiAddress || amountRaw === null || !publicClient || blocker) return
    setError(''); setBusy(true); setSteps(fresh()); setLinks({}); setFinished(false); setWaited(0)
    let burnHash: Hex | null = null
    try {
      setStep('check', 'active')
      const arc = await checkArcSide(publicClient, address, amountRaw)
      if (!arc.ok) throw new Error(arc.problems[0])
      const bps = feeBps ?? (await fetchStandardFeeBps())
      const fee = maxFeeFor(amountRaw, bps)
      if (fee >= amountRaw) throw new Error('The amount is too small for the transfer fee.')
      const gas = await suiBalance(suiClient, suiAddress)
      if (!hasEnoughSui(gas)) throw new Error(`Add at least ${formatSui(MIN_SUI_FOR_MINT)} SUI to your Sui wallet first. Without it the USDC would be burned on Arc but could not be minted on Sui.`)
      setStep('check', 'done')
      if (!onArc) await switchChainAsync({ chainId: ARC_CHAIN_ID })

      if (needsApproval(arc.allowance, amountRaw)) {
        setStep('approve', 'active')
        await simulateApprove(publicClient, address, amountRaw)
        const approveHash = await writeContractAsync({ address: ARC_CCTP.usdc as Address, abi: erc20Abi, functionName: 'approve', args: [ARC_CCTP.tokenMessengerV2 as Address, amountRaw], chainId: ARC_CHAIN_ID })
        setLinks((p) => ({ ...p, approve: arcExplorerTx(approveHash) }))
        const r = await publicClient.waitForTransactionReceipt({ hash: approveHash })
        if (r.status !== 'success') throw new Error('The approval did not go through on Arc.')
      }
      setStep('approve', 'done')

      setStep('burn', 'active')
      const plan = { amount: amountRaw, suiRecipient: suiAddress, maxFee: fee }
      await simulateBurn(publicClient, address, plan)
      burnHash = await writeContractAsync({ address: ARC_CCTP.tokenMessengerV2 as Address, abi: tokenMessengerV2Abi, functionName: 'depositForBurn', args: burnArgs(plan), chainId: ARC_CHAIN_ID })
      // Saved straight away: from here the transfer can always be finished without burning again.
      const storage = browserStorage()
      const record = storage ? saveBurn(storage, { burnTxHash: burnHash, owner: address, suiRecipient: suiAddress, amount: amountRaw.toString() }) : null
      void record
      bumpStore()
      setLinks((p) => ({ ...p, burn: arcExplorerTx(burnHash as string) }))
      appStore.createPendingTxRecord({
        txHash: burnHash, chainId: ARC_CHAIN_ID, direction: 'sent', amount: amount.trim(), fromAddress: address, toAddress: address,
        kind: 'bridge', symbol: 'USDC', summary: `${amount.trim()} USDC from Arc to Sui via Circle`,
      })
      const r = await publicClient.waitForTransactionReceipt({ hash: burnHash })
      if (r.status !== 'success') {
        if (storage) forget(storage, burnHash) // reverted: nothing was burned
        appStore.failTxRecord(burnHash)
        bumpStore()
        throw new Error('The burn was reverted on Arc, so no USDC left your wallet.')
      }
      if (storage) markBurned(storage, burnHash)
      appStore.updateTxRecord(burnHash, { status: 'processing' })
      setStep('burn', 'done')
      await mintPhase({ burnTxHash: burnHash, owner: address.toLowerCase(), suiRecipient: suiAddress, amount: amountRaw.toString(), createdAt: Date.now(), status: 'burned' })
    } catch (e) {
      setError(burnHash ? `${errText(e)} Your USDC is burned on Arc and safe. Use Resume to finish the mint.` : errText(e))
      setSteps((p) => { const n = { ...p }; for (const s of ORDER) if (n[s] === 'active') n[s] = 'error'; return n })
    } finally {
      setBusy(false)
    }
  }

  async function resume() {
    if (!saved || !publicClient || !suiAddress) return
    setError(''); setBusy(true); setSteps({ ...fresh(), check: 'done', approve: 'done', burn: 'done' }); setLinks({ burn: arcExplorerTx(saved.burnTxHash) })
    try {
      const storage = browserStorage()
      if (saved.status === 'submitted') {
        setStep('burn', 'active')
        const r = await publicClient.waitForTransactionReceipt({ hash: saved.burnTxHash as Hex, timeout: 120_000 })
        if (r.status !== 'success') {
          if (storage) forget(storage, saved.burnTxHash)
          bumpStore()
          throw new Error('That burn was reverted on Arc, so no USDC was burned. Nothing to resume.')
        }
        if (storage) markBurned(storage, saved.burnTxHash)
        setStep('burn', 'done')
      }
      await mintPhase(saved)
    } catch (e) {
      setError(errText(e))
      setSteps((p) => { const n = { ...p }; for (const s of ORDER) if (n[s] === 'active') n[s] = 'error'; return n })
    } finally {
      setBusy(false)
    }
  }

  const showProgress = busy || finished || ORDER.some((s) => steps[s] !== 'idle')

  // Coin screens around the transfer. They follow the real steps below, including the wait for Circle's attestation.
  const flow = useBridgeFlow(
    busy,
    finished ? (links.burn ?? 'done') : '',
    () => bridgeFlowData({
      from: 'Arc', to: 'Sui', amountIn: amount.trim(),
      amountOut: amountRaw !== null && maxFee !== null && maxFee < amountRaw ? formatUnits(amountRaw - maxFee, 6) : amount.trim(),
      rows: [
        { label: 'Route', value: 'Circle CCTP, standard transfer', icon: 'route' },
        ...(feeBps !== null ? [{ label: 'Maximum fee', value: `${feeBps / 100}%`, icon: 'fee' as const }] : []),
      ],
      note: "Shown after Circle's maximum fee. Your receipts have the exact amounts.",
    }),
  )
  if (flow.phase !== 'closed' && flow.frozen) {
    const current = ORDER.find((x) => steps[x] === 'active')
    return (
      <SwapFlowScreen
        {...flow.frozen.data} copy={flow.frozen.copy} phase={flow.phase}
        status={current ? `${LABEL[current]}${current === 'attest' && waited > 0 ? ` (${waited * 3}s)` : ''}...` : undefined}
        receipt={(
          <div className="space-y-2 text-sm">
            {([['approve', links.approve], ['burn', links.burn], ['mint', links.mint]] as const).map(([k, url]) => url ? (
              <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="block underline" style={{ color: 'var(--tone-text)' }}>{LABEL[k]}</a>
            ) : null)}
          </div>
        )}
        canConfirm onBack={flow.close} onConfirm={flow.close} onDone={flow.close} onHide={flow.close}
      />
    )
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-2xl p-3" data-tp="">
        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Arc wallet (sender)</p>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="mono truncate" style={{ color: 'var(--ink)' }}>{address ? shortAddr(address) : 'Not connected'}</span>
          {address && !onArc && (
            <button type="button" className="rounded-full px-3 h-8 text-xs font-semibold" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}
              onClick={() => void switchChainAsync({ chainId: ARC_CHAIN_ID })}>Switch to Arc</button>
          )}
          {address && onArc && <span className="text-xs" style={{ color: 'var(--success)' }}>Arc Mainnet</span>}
        </div>
      </div>

      <div className="space-y-2 rounded-2xl p-3" data-tp="">
        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Sui wallet (recipient and mint signer)</p>
        <SuiWalletPanel />
        {suiAddress && (
          <div className="space-y-1 pt-1 text-xs">
            <p style={{ color: 'var(--muted)' }}>USDC will arrive at this Sui address:</p>
            <p className="mono break-all" style={{ color: 'var(--ink)' }}>{suiAddress}</p>
            <p style={{ color: suiGas !== undefined && !gasOk ? 'var(--danger)' : 'var(--muted)' }}>
              SUI for gas: {suiGas === undefined ? 'checking...' : suiGas === null ? 'unknown' : formatSui(suiGas)} (needs at least {formatSui(MIN_SUI_FOR_MINT)}; you pay the mint fee in SUI)
            </p>
          </div>
        )}
      </div>

      {saved && !busy && !finished && (
        <div className="space-y-2 rounded-2xl p-3 text-sm" style={{ background: 'var(--warning-bg, var(--surface-muted))' }}>
          <p className="font-semibold" style={{ color: 'var(--ink)' }}>Unfinished transfer</p>
          <p style={{ color: 'var(--ink-2)' }}>
            {Number(saved.amount) / 1_000_000} USDC was sent from Arc toward <span className="mono">{shortAddr(saved.suiRecipient)}</span> on Sui. Finish the mint, nothing will be burned again.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={!suiAddress || !suiMainnet} onClick={() => void resume()}>{suiAddress ? 'Resume mint on Sui' : 'Connect your Sui wallet to resume'}</Button>
            <a href={arcExplorerTx(saved.burnTxHash)} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1 text-xs font-semibold" style={{ color: 'var(--tone-text)' }}>Burn on Arc <ExternalLink size={12} /></a>
          </div>
        </div>
      )}

      {!saved && !finished && (
        <label className="flex items-start gap-2 px-1 text-xs" style={{ color: 'var(--ink-2)' }}>
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4" />
          <span>I checked that the Sui address above is mine. USDC sent to a wrong address cannot be recovered.</span>
        </label>
      )}

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
          <AlertCircle size={16} className="flex-shrink-0 mt-0.5" /><span className="text-sm">{error}</span>
        </div>
      )}

      {finished ? (
        <Button className="w-full !h-14 !rounded-full" size="lg" variant="secondary" onClick={() => { setFinished(false); setSteps(fresh()); setLinks({}); setConfirmed(false); onDone() }}>Bridge again</Button>
      ) : (
        <Button className="w-full !h-14 !rounded-full" size="lg" loading={busy} disabled={busy || !!blocker} onClick={() => void start()}>
          {busy ? 'Working...' : blocker || `Bridge ${amount.trim()} USDC to Sui`}
        </Button>
      )}

      {showProgress && (
        <div className="space-y-3 rounded-2xl p-4" data-tc="">
          <h3 className="display text-sm font-semibold" style={{ color: 'var(--ink)' }}>Progress</h3>
          {ORDER.map((s) => {
            const st = steps[s]
            const link = s === 'approve' ? links.approve : s === 'burn' ? links.burn : s === 'mint' ? links.mint : s === 'attest' && saved ? irisMessageUrl(saved.burnTxHash) : undefined
            return (
              <div key={s} className="flex items-center gap-3 text-sm">
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full"
                  style={{ background: st === 'done' ? 'var(--success-bg)' : st === 'error' ? 'var(--danger-bg)' : 'var(--surface-muted)', color: st === 'done' ? 'var(--success)' : st === 'error' ? 'var(--danger)' : 'var(--muted)' }}>
                  {st === 'done' ? <Check size={14} /> : st === 'error' ? <AlertCircle size={14} /> : st === 'active' ? <Loader2 size={14} className="animate-spin" /> : null}
                </span>
                <span className="flex-1" style={{ color: 'var(--ink)' }}>{LABEL[s]}{s === 'attest' && st === 'active' && waited > 0 ? ` (${waited * 3}s)` : ''}</span>
                {link && <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`${LABEL[s]}: open link`} style={{ color: 'var(--tone-text)' }}><ExternalLink size={13} /></a>}
              </div>
            )
          })}
          {finished && <p className="text-sm font-semibold" style={{ color: 'var(--success)' }}>Done. The USDC was minted on Sui.</p>}
        </div>
      )}
    </div>
  )
}
