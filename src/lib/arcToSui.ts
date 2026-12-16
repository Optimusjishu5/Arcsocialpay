// The Arc side of the Arc to Sui route, and the attestation lookup. Everything here is plain functions, so the call
// data can be tested without a wallet. Nothing signs or sends anything by itself.

import { encodeFunctionData, parseAbi, type Address, type Hex, type PublicClient } from 'viem'
import { isValidSuiAddress, normalizeSuiAddress } from '@mysten/sui/utils'
import { ARC_CCTP, ARC_DOMAIN, IRIS_API_URL, MIN_FINALITY_STANDARD, SUI_DOMAIN } from './suiCctp'

export const erc20Abi = parseAbi([
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
])

export const tokenMessengerV2Abi = parseAbi([
  'function depositForBurn(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold)',
])

export const ZERO_BYTES32 = `0x${'0'.repeat(64)}` as Hex

/** A Sui address as the 32-byte mint recipient. Throws for anything that is not a valid Sui address. */
export function suiRecipientBytes32(address: string): Hex {
  if (!isValidSuiAddress(address)) throw new Error('That is not a valid Sui address.')
  const full = normalizeSuiAddress(address)
  if (!/^0x[0-9a-f]{64}$/.test(full)) throw new Error('That is not a valid Sui address.')
  return full as Hex
}

/** Whole-USDC text such as "1.25" as 6-decimal units. Rejects empty, negative, zero and too many decimals. */
export function parseUsdcAmount(text: string): bigint | null {
  const t = text.trim()
  if (!/^\d+(\.\d{1,6})?$/.test(t)) return null
  const [whole, frac = ''] = t.split('.')
  const raw = BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0'))
  return raw > 0n ? raw : null
}

/** The highest fee we allow for the transfer: the published minimum in basis points, rounded up. */
export function maxFeeFor(amount: bigint, minimumFeeBps: number): bigint {
  if (!Number.isFinite(minimumFeeBps) || minimumFeeBps <= 0) return 0n
  const bps = BigInt(Math.ceil(minimumFeeBps * 1000)) // allow fractional basis points
  return (amount * bps + 9_999_999n) / 10_000_000n
}

/** Circle's published fee for a Standard Transfer from Arc to Sui, in basis points. */
export async function fetchStandardFeeBps(fetchImpl: typeof fetch = fetch): Promise<number> {
  const res = await fetchImpl(`${IRIS_API_URL}/v2/burn/USDC/fees/${ARC_DOMAIN}/${SUI_DOMAIN}`)
  if (!res.ok) throw new Error(`Circle's fee service answered ${res.status}.`)
  const rows = (await res.json()) as Array<{ finalityThreshold?: number; minimumFee?: number }>
  const row = rows.find((r) => r.finalityThreshold === MIN_FINALITY_STANDARD)
  if (!row || typeof row.minimumFee !== 'number') throw new Error('Circle did not publish a Standard Transfer fee for Arc to Sui.')
  return row.minimumFee
}

export interface BurnPlan { amount: bigint; suiRecipient: string; maxFee: bigint }

/** The exact arguments of depositForBurn for Arc to Sui. Standard Transfer, anyone may submit the mint. */
export function burnArgs(plan: BurnPlan) {
  return [
    plan.amount,
    SUI_DOMAIN,
    suiRecipientBytes32(plan.suiRecipient),
    ARC_CCTP.usdc as Address,
    ZERO_BYTES32,
    plan.maxFee,
    MIN_FINALITY_STANDARD,
  ] as const
}

export function burnCalldata(plan: BurnPlan): Hex {
  return encodeFunctionData({ abi: tokenMessengerV2Abi, functionName: 'depositForBurn', args: burnArgs(plan) })
}

export function approveCalldata(amount: bigint): Hex {
  return encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [ARC_CCTP.tokenMessengerV2 as Address, amount] })
}

export const needsApproval = (allowance: bigint, amount: bigint) => allowance < amount

export interface ArcChecks {
  ok: boolean
  problems: string[]
  balance: bigint
  allowance: bigint
}

/** Reads what the Arc side needs before anything is signed. */
export async function checkArcSide(client: PublicClient, owner: Address, amount: bigint): Promise<ArcChecks> {
  const [balance, allowance] = await Promise.all([
    client.readContract({ address: ARC_CCTP.usdc as Address, abi: erc20Abi, functionName: 'balanceOf', args: [owner] }),
    client.readContract({ address: ARC_CCTP.usdc as Address, abi: erc20Abi, functionName: 'allowance', args: [owner, ARC_CCTP.tokenMessengerV2 as Address] }),
  ])
  const problems: string[] = []
  if (balance < amount) problems.push('Your Arc USDC balance is lower than the amount.')
  return { ok: problems.length === 0, problems, balance, allowance }
}

/** Dry-runs the approval. A revert here is reported before the wallet is asked to sign. */
export async function simulateApprove(client: PublicClient, owner: Address, amount: bigint) {
  await client.simulateContract({
    account: owner, address: ARC_CCTP.usdc as Address, abi: erc20Abi, functionName: 'approve',
    args: [ARC_CCTP.tokenMessengerV2 as Address, amount],
  })
}

/** Dry-runs the burn. Needs the approval to be in place, so it runs after the approval confirms. */
export async function simulateBurn(client: PublicClient, owner: Address, plan: BurnPlan) {
  await client.simulateContract({
    account: owner, address: ARC_CCTP.tokenMessengerV2 as Address, abi: tokenMessengerV2Abi, functionName: 'depositForBurn',
    args: burnArgs(plan),
  })
}

// --- Attestation ---------------------------------------------------------------------------------------------

export type AttestationState =
  | { state: 'pending' }
  | { state: 'ready'; message: string; attestation: string }
  | { state: 'rate-limited' }

/** One look at Circle's attestation service for a burn on Arc. Returns pending until the attestation is signed. */
export async function fetchAttestation(burnTxHash: string, fetchImpl: typeof fetch = fetch): Promise<AttestationState> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(burnTxHash)) throw new Error('That is not a transaction hash.')
  const res = await fetchImpl(`${IRIS_API_URL}/v2/messages/${ARC_DOMAIN}?transactionHash=${burnTxHash}`)
  if (res.status === 404) return { state: 'pending' }
  if (res.status === 429) return { state: 'rate-limited' }
  if (!res.ok) throw new Error(`Circle's attestation service answered ${res.status}.`)
  const data = (await res.json()) as { messages?: Array<{ message?: string; attestation?: string; status?: string }> }
  const m = data.messages?.[0]
  if (m?.message && m.attestation && m.attestation !== 'PENDING' && m.message !== '0x') {
    return { state: 'ready', message: m.message, attestation: m.attestation }
  }
  return { state: 'pending' }
}

/** Polls every few seconds until the attestation is ready. Stops when the signal is aborted. */
export async function waitForAttestation(
  burnTxHash: string,
  opts: { signal?: AbortSignal; intervalMs?: number; fetchImpl?: typeof fetch; onTick?: (n: number) => void } = {},
): Promise<{ message: string; attestation: string }> {
  const interval = opts.intervalMs ?? 3000
  for (let n = 0; ; n++) {
    if (opts.signal?.aborted) throw new Error('Stopped waiting for the attestation.')
    const r = await fetchAttestation(burnTxHash, opts.fetchImpl)
    if (r.state === 'ready') return { message: r.message, attestation: r.attestation }
    if (r.state === 'rate-limited') throw new Error("Circle's attestation service is rate limiting this browser. Wait a few minutes and use Resume.")
    opts.onTick?.(n)
    await new Promise((resolve) => setTimeout(resolve, interval))
  }
}
