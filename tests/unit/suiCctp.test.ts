import { describe, expect, test } from 'bun:test'
import { decodeFunctionData } from 'viem'
import {
  approveCalldata, burnArgs, burnCalldata, fetchAttestation, fetchStandardFeeBps, maxFeeFor, needsApproval,
  parseUsdcAmount, suiRecipientBytes32, tokenMessengerV2Abi, waitForAttestation, ZERO_BYTES32, erc20Abi,
} from '../../src/lib/arcToSui'
import { ARC_CCTP, ARC_DOMAIN, IRIS_API_URL, MIN_FINALITY_STANDARD, SUI_CCTP, SUI_DOMAIN, arcExplorerTx, suiExplorerTx } from '../../src/lib/suiCctp'
import { parseRouteFlag, suiRouteVisible } from '../../src/lib/featureFlags'

const SUI = '0x' + 'ab'.repeat(32)

describe('pinned config', () => {
  test('uses the documented mainnet domains and the mainnet attestation service', () => {
    expect(ARC_DOMAIN).toBe(26)
    expect(SUI_DOMAIN).toBe(8)
    expect(ARC_CCTP.chainId).toBe(5042)
    expect(IRIS_API_URL).toBe('https://iris-api.circle.com')
    expect(IRIS_API_URL).not.toContain('sandbox')
    expect(SUI_CCTP.network).toBe('mainnet')
    expect(SUI_CCTP.grpcUrl).toContain('mainnet')
    expect(MIN_FINALITY_STANDARD).toBe(2000)
  })
  test('no testnet ids are present', () => {
    const all = JSON.stringify({ ARC_CCTP, SUI_CCTP }).toLowerCase()
    for (const t of ['0xe9678cd4', '0xa1ec7fc0', '0x8fe6b999', '0x267d3c0c', '0xbe847904']) expect(all).not.toContain(t)
    expect(SUI_CCTP.usdcType.startsWith('0xdba34672')).toBe(true)
  })
  test('explorer links', () => {
    expect(arcExplorerTx('0xabc')).toBe('https://explorer.arc.io/tx/0xabc')
    expect(suiExplorerTx('D1g3st')).toBe('https://suiscan.xyz/mainnet/tx/D1g3st')
  })
})

describe('amounts and recipient', () => {
  test('parses USDC text into 6-decimal units and refuses bad input', () => {
    expect(parseUsdcAmount('1')).toBe(1_000_000n)
    expect(parseUsdcAmount('0.5')).toBe(500_000n)
    expect(parseUsdcAmount('12.345678')).toBe(12_345_678n)
    for (const bad of ['', '0', '0.0', '-1', '1.2345678', 'abc', '1e6', ' ']) expect(parseUsdcAmount(bad)).toBeNull()
  })
  test('a Sui address becomes 32 lowercase bytes; invalid ones throw', () => {
    expect(suiRecipientBytes32(SUI)).toBe(SUI as `0x${string}`)
    expect(() => suiRecipientBytes32('0x2')).toThrow() // short forms are refused, only full 32-byte addresses
    expect(suiRecipientBytes32(SUI.toUpperCase().replace('0X', '0x'))).toBe(SUI as `0x${string}`)
    expect(() => suiRecipientBytes32('0xnothex')).toThrow()
    expect(() => suiRecipientBytes32('')).toThrow()
    expect(() => suiRecipientBytes32('0x' + 'ab'.repeat(33))).toThrow()
  })
  test('the max fee follows the published fee and is never negative', () => {
    expect(maxFeeFor(1_000_000n, 0)).toBe(0n)
    expect(maxFeeFor(1_000_000n, 1)).toBe(100n) // 1 basis point of 1 USDC
    expect(maxFeeFor(1_000_000n, 1.3)).toBe(130n)
    expect(maxFeeFor(1_000_000n, -5)).toBe(0n)
  })
})

describe('burn call data', () => {
  const plan = { amount: 1_000_000n, suiRecipient: SUI, maxFee: 0n }
  test('depositForBurn carries the amount, domain 8, the Sui address, Arc USDC, a zero caller and Standard finality', () => {
    const decoded = decodeFunctionData({ abi: tokenMessengerV2Abi, data: burnCalldata(plan) })
    expect(decoded.functionName).toBe('depositForBurn')
    const [amount, domain, recipient, burnToken, caller, maxFee, finality] = decoded.args as readonly [bigint, number, string, string, string, bigint, number]
    expect(amount).toBe(1_000_000n)
    expect(domain).toBe(8)
    expect(recipient).toBe(SUI)
    expect(burnToken.toLowerCase()).toBe(ARC_CCTP.usdc.toLowerCase())
    expect(caller).toBe(ZERO_BYTES32)
    expect(maxFee).toBe(0n)
    expect(finality).toBe(2000)
    expect(burnArgs(plan)[1]).toBe(SUI_DOMAIN)
  })
  test('the approval is for exactly the amount, to the TokenMessengerV2', () => {
    const d = decodeFunctionData({ abi: erc20Abi, data: approveCalldata(1_000_000n) })
    expect(d.functionName).toBe('approve')
    expect((d.args![0] as string).toLowerCase()).toBe(ARC_CCTP.tokenMessengerV2.toLowerCase())
    expect(d.args![1]).toBe(1_000_000n)
    expect(needsApproval(999_999n, 1_000_000n)).toBe(true)
    expect(needsApproval(1_000_000n, 1_000_000n)).toBe(false)
  })
  test('a bad Sui address cannot be encoded into a burn', () => {
    expect(() => burnCalldata({ amount: 1n, suiRecipient: 'nope', maxFee: 0n })).toThrow()
  })
})

const resp = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status })
const HASH = '0x' + '1'.repeat(64)

describe('attestation', () => {
  test('asks the mainnet service for source domain 26 and the burn hash', async () => {
    let seen = ''
    await fetchAttestation(HASH, (async (u: string) => { seen = u; return resp(404) }) as unknown as typeof fetch)
    expect(seen).toBe(`https://iris-api.circle.com/v2/messages/26?transactionHash=${HASH}`)
  })
  test('pending, ready and rate-limited answers', async () => {
    const f = (r: Response) => (async () => r) as unknown as typeof fetch
    expect(await fetchAttestation(HASH, f(resp(404)))).toEqual({ state: 'pending' })
    expect(await fetchAttestation(HASH, f(resp(200, { messages: [{ message: '0xabc', attestation: 'PENDING' }] })))).toEqual({ state: 'pending' })
    expect(await fetchAttestation(HASH, f(resp(200, { messages: [{ message: '0x', attestation: '0x12' }] })))).toEqual({ state: 'pending' })
    expect(await fetchAttestation(HASH, f(resp(200, { messages: [{ message: '0xabc', attestation: '0xdef' }] })))).toEqual({ state: 'ready', message: '0xabc', attestation: '0xdef' })
    expect(await fetchAttestation(HASH, f(resp(429)))).toEqual({ state: 'rate-limited' })
    await expect(fetchAttestation(HASH, f(resp(500)))).rejects.toThrow()
    await expect(fetchAttestation('0x123')).rejects.toThrow()
  })
  test('waits until ready, stops when told to, and stops on a rate limit', async () => {
    let n = 0
    const f = (async () => (++n < 3 ? resp(404) : resp(200, { messages: [{ message: '0xaa', attestation: '0xbb' }] }))) as unknown as typeof fetch
    expect(await waitForAttestation(HASH, { fetchImpl: f, intervalMs: 1 })).toEqual({ message: '0xaa', attestation: '0xbb' })
    expect(n).toBe(3)
    const ctl = new AbortController(); ctl.abort()
    await expect(waitForAttestation(HASH, { signal: ctl.signal, fetchImpl: (async () => resp(404)) as unknown as typeof fetch })).rejects.toThrow()
    await expect(waitForAttestation(HASH, { fetchImpl: (async () => resp(429)) as unknown as typeof fetch, intervalMs: 1 })).rejects.toThrow(/rate limiting/)
  })
  test('reads the published Standard fee for Arc to Sui', async () => {
    let seen = ''
    const f = (async (u: string) => { seen = u; return resp(200, [{ finalityThreshold: 1000, minimumFee: 1 }, { finalityThreshold: 2000, minimumFee: 0 }]) }) as unknown as typeof fetch
    expect(await fetchStandardFeeBps(f)).toBe(0)
    expect(seen).toBe('https://iris-api.circle.com/v2/burn/USDC/fees/26/8')
    await expect(fetchStandardFeeBps((async () => resp(200, [{ finalityThreshold: 1000, minimumFee: 1 }])) as unknown as typeof fetch)).rejects.toThrow()
  })
})

describe('feature flag', () => {
  test('on by default, off hides it, testers need the opt-in', () => {
    expect(parseRouteFlag(undefined)).toBe('on')
    expect(parseRouteFlag('')).toBe('on')
    expect(parseRouteFlag('off')).toBe('off')
    expect(parseRouteFlag('nonsense')).toBe('off')
    expect(parseRouteFlag(' ON ')).toBe('on')
    expect(parseRouteFlag('testers')).toBe('testers')
    expect(suiRouteVisible('off', true)).toBe(false)
    expect(suiRouteVisible('testers', false)).toBe(false)
    expect(suiRouteVisible('testers', true)).toBe(true)
    expect(suiRouteVisible('on', false)).toBe(true)
  })
})
