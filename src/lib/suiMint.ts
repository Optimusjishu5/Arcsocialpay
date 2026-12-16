// The Sui side of the Arc to Sui route: build the CCTP mint transaction, check the wallet's SUI, simulate it.
// The transaction mirrors Circle's quickstart (Arc to Sui tab) with mainnet package and state ids.

import { SuiGrpcClient } from '@mysten/sui/grpc'
import { Transaction } from '@mysten/sui/transactions'
import { isValidSuiAddress, normalizeSuiAddress } from '@mysten/sui/utils'
import { MIN_SUI_FOR_MINT, SUI_CCTP } from './suiCctp'

const SUI_COIN_TYPE = '0x2::sui::SUI'
const HANDLER_AUTH_TYPE = `${SUI_CCTP.handlerPackageId}::handler::Auth`

export function createSuiClient(): SuiGrpcClient {
  return new SuiGrpcClient({ network: SUI_CCTP.network, baseUrl: SUI_CCTP.grpcUrl })
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) throw new Error('The attestation data is not valid hex.')
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  return out
}

/** receive_message, prepare_mint, handler::mint, complete_mint, as one programmable transaction. */
export function buildMintTransaction(input: { message: string; attestation: string; sender: string }): Transaction {
  if (!isValidSuiAddress(input.sender)) throw new Error('The Sui address is not valid.')
  const c = SUI_CCTP
  const tx = new Transaction()
  tx.setSender(normalizeSuiAddress(input.sender))

  const [receipt] = tx.moveCall({
    target: `${c.mtV2PackageId}::receive_message::receive_message`,
    arguments: [
      tx.pure.vector('u8', Array.from(hexToBytes(input.message))),
      tx.pure.vector('u8', Array.from(hexToBytes(input.attestation))),
      tx.object(c.mtV2StateId),
    ],
  })
  const [mintReceipt] = tx.moveCall({
    target: `${c.tmmV2PackageId}::handle_receive_message::prepare_mint`,
    arguments: [receipt, tx.object(c.tmmV2StateId), tx.object(c.clockId)],
    typeArguments: [c.usdcType],
  })
  const [completeMintTicket] = tx.moveCall({
    target: `${c.handlerPackageId}::handler::mint`,
    arguments: [tx.object(c.handlerStateId), mintReceipt, tx.object(c.tmmV2StateId), tx.object(c.treasuryId), tx.object(c.denyListId)],
  })
  tx.moveCall({
    target: `${c.tmmV2PackageId}::handle_receive_message::complete_mint`,
    arguments: [completeMintTicket, tx.object(c.tmmV2StateId), tx.object(c.mtV2StateId)],
    typeArguments: [c.usdcType, HANDLER_AUTH_TYPE],
  })
  return tx
}

/** The wallet's SUI balance in MIST, or null if the node could not be reached. */
export async function suiBalance(client: SuiGrpcClient, owner: string): Promise<bigint | null> {
  try {
    const r = await client.core.getBalance({ owner: normalizeSuiAddress(owner), coinType: SUI_COIN_TYPE })
    return BigInt(r.balance.balance)
  } catch {
    return null
  }
}

export const hasEnoughSui = (balance: bigint | null) => balance !== null && balance >= MIN_SUI_FOR_MINT

export const formatSui = (mist: bigint) => {
  const whole = mist / 1_000_000_000n
  const frac = (mist % 1_000_000_000n).toString().padStart(9, '0').slice(0, 4).replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : `${whole}`
}

export interface MintSimulation { ok: boolean; error?: string }

/** Dry-runs the mint on the Sui node. Nothing is signed or sent. */
export async function simulateMint(client: SuiGrpcClient, tx: Transaction): Promise<MintSimulation> {
  try {
    const res = await client.core.simulateTransaction({ transaction: tx, include: { effects: true } })
    if (res.$kind === 'Transaction') return { ok: true }
    return { ok: false, error: mintErrorMessage(res.FailedTransaction?.status?.error ?? 'The simulation failed.') }
  } catch (e) {
    return { ok: false, error: mintErrorMessage(e) }
  }
}

/** Plain-language text for the failures a person can act on. */
export function mintErrorMessage(e: unknown): string {
  const raw = typeof e === 'string' ? e : e instanceof Error ? e.message : JSON.stringify(e)
  const text = raw.toLowerCase()
  if (/insufficient.*gas|gascoin|no valid gas|balance of gas/.test(text)) return 'This Sui wallet does not have enough SUI to pay for the mint. Add a little SUI, then resume.'
  if (/rejected|denied|declined|cancel/.test(text)) return 'The Sui wallet request was cancelled.'
  if (/already|nonce|used|duplicate/.test(text)) return 'This transfer was already received on Sui, so the USDC should be in the recipient wallet.'
  if (/attestation|signature|invalid message/.test(text)) return "Circle's attestation did not pass Sui's check. Wait a moment and try the mint again."
  return raw.length > 200 ? `${raw.slice(0, 200)}...` : raw
}
