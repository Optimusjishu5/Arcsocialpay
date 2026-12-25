import { NextResponse } from 'next/server'
import {
  isTursoConfigured,
  ensureTxSchema,
  listTxRecords,
  getTxRecordParties,
  upsertTxRecord,
} from '@/lib/turso'
import { isTxHash } from '@/lib/arcExplorers'
import { verifyTransaction } from '@/server/arcRpc'
import { rateLimit, tooManyRequests } from '@/server/guard'
import { jsonWithEtag } from '@/lib/etag'
import { badRequest, forbidden, limitWallet, namesAnotherWallet, readJson, sessionOrDeny } from '@/lib/socialWrite'

const HASH = /^0x[0-9a-fA-F]{64}$/
const STATUSES = ['pending', 'processing', 'confirmed', 'failed', 'cancelled']
const KINDS = ['payment', 'swap', 'bridge', 'batch', 'request', 'split', 'schedule', 'other']
const lc = (s: unknown) => (typeof s === 'string' ? s.toLowerCase() : '')

/** Your own payment history. The wallet comes from the session: another wallet's history cannot be asked for. */
export async function GET(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json(
      { configured: false, records: [], hint: 'Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to enable persistent payment history.' },
      { status: 200 },
    )
  }
  const auth = sessionOrDeny(req)
  if ('deny' in auth) return auth.deny
  const me = auth.me
  try {
    const url = new URL(req.url)
    // The address in the query is only accepted when it is the signed-in wallet.
    if (namesAnotherWallet(url.searchParams.get('address') ?? '', me)) return forbidden()
    const limited = limitWallet(me, 'txRead')
    if (limited) return limited
    await ensureTxSchema()
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 200, 1), 2000)
    const records = await listTxRecords(me, limit)
    return jsonWithEtag(req, { configured: true, records }, { privateData: true })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to list payment history' },
      { status: 500 },
    )
  }
}

interface Body {
  id?: unknown
  txHash?: unknown
  chainId?: unknown
  direction?: unknown
  amount?: unknown
  fromAddress?: unknown
  toAddress?: unknown
  status?: unknown
  timestamp?: unknown
  note?: unknown
  blockNumber?: unknown
  kind?: unknown
  summary?: unknown
  symbol?: unknown
}

/**
 * Saves a payment record for the signed-in wallet. The wallet must be the sender or the receiver named in the record,
 * and an existing record can only be changed by one of the two wallets it names.
 */
export async function POST(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false, error: 'Turso not configured' }, { status: 503 })
  }
  const auth = sessionOrDeny(req)
  if ('deny' in auth) return auth.deny
  const me = auth.me
  try {
    const body = await readJson<Body>(req)
    if (!body) return badRequest('Invalid JSON')
    if (typeof body.txHash !== 'string' || !HASH.test(body.txHash)) return badRequest('txHash is not a transaction hash')
    const fromAddress = typeof body.fromAddress === 'string' ? body.fromAddress : ''
    const toAddress = typeof body.toAddress === 'string' ? body.toAddress : ''
    if (fromAddress.length > 80 || toAddress.length > 80) return badRequest('address is too long')
    // You can only save payments you are part of.
    if (lc(fromAddress) !== me && lc(toAddress) !== me) return forbidden()
    const chainId = typeof body.chainId === 'number' && Number.isInteger(body.chainId) && body.chainId > 0 ? body.chainId : 5042
    const direction = body.direction === 'received' ? 'received' : 'sent'
    if (typeof body.amount === 'string' && body.amount.length > 64) return badRequest('amount is too long')
    if (typeof body.note === 'string' && body.note.length > 500) return badRequest('note is too long')
    if (body.status !== undefined && (typeof body.status !== 'string' || !STATUSES.includes(body.status))) return badRequest('status is not valid')

    const limitedIp = rateLimit(req, 'tx-history', 120)
    if (!limitedIp.ok) return tooManyRequests(limitedIp.retryAfter)
    const limited = limitWallet(me, 'tx')
    if (limited) return limited

    await ensureTxSchema()
    // A saved record belongs to the two wallets it names: nobody else can change it by sending the same hash.
    const saved = await getTxRecordParties(body.txHash)
    if (saved && lc(saved.from) !== me && lc(saved.to) !== me) return forbidden()

    // A saved payment must be a real Arc transaction. What the Arc node says (outcome, block, time)
    // replaces what the browser claimed; a payment the node does not know yet can only be saved as pending.
    let status = typeof body.status === 'string' ? body.status : undefined
    let blockNumber = typeof body.blockNumber === 'number' ? body.blockNumber : undefined
    let timestamp = typeof body.timestamp === 'number' && Number.isFinite(body.timestamp) ? body.timestamp : undefined
    if (chainId === 5042) {
      if (!isTxHash(body.txHash)) return badRequest('txHash is not a transaction hash')
      const onChain = await verifyTransaction(body.txHash).catch(() => null) // node unreachable: keep as sent
      if (onChain && !onChain.found && status === 'confirmed') {
        return NextResponse.json({ error: 'Transaction is not on Arc (yet), so it cannot be saved as settled' }, { status: 422 })
      }
      if (onChain?.found) {
        if (!onChain.verified) return NextResponse.json({ error: 'Arc data for this transaction is inconsistent' }, { status: 422 })
        // The two wallets named in the record must really be part of that transaction, so nobody can attach
        // a real transaction hash to a payment that never happened between those wallets.
        const sender = lc(onChain.from)
        const related =
          lc(fromAddress) === sender ||
          onChain.usdcTransfers.some((t) => lc(t.from) === lc(fromAddress) && lc(t.to) === lc(toAddress))
        if (!related) {
          return NextResponse.json({ error: 'This record does not match the transaction on Arc' }, { status: 422 })
        }
        status = onChain.status === 'success' ? 'confirmed' : 'failed'
        blockNumber = onChain.blockNumber
        timestamp = onChain.timestamp
      }
    }
    await upsertTxRecord({
      id: typeof body.id === 'string' && body.id.length <= 128 ? body.id : body.txHash,
      txHash: body.txHash,
      chainId,
      direction,
      amount: typeof body.amount === 'string' ? body.amount : '',
      fromAddress,
      toAddress,
      status: status ?? 'pending',
      timestamp: timestamp ?? Date.now(),
      note: typeof body.note === 'string' ? body.note : undefined,
      blockNumber,
      kind: typeof body.kind === 'string' && KINDS.includes(body.kind) ? body.kind : undefined,
      summary: typeof body.summary === 'string' ? body.summary.slice(0, 200) : undefined,
      symbol: typeof body.symbol === 'string' ? body.symbol.slice(0, 12) : undefined,
    })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to save payment record' },
      { status: 500 },
    )
  }
}
