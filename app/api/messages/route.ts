import { NextResponse } from 'next/server'
import { isAddress } from 'viem'
import {
  isTursoConfigured,
  ensureChatSchema,
  getConversationFor,
  listMessages,
  insertMessage,
  updatePaymentStatus,
} from '@/lib/turso'
import { verifyChatSignature } from '@/lib/chatAuth'
import { requireSession } from '@/lib/session'
import { verifyPaymentCard } from '@/lib/paymentCheck'
import { jsonWithEtag } from '@/lib/etag'

const MAX_CONTENT_CHARS = 4000
const unauthorized = () => NextResponse.json({ error: 'Sign in with your wallet to use chat' }, { status: 401, headers: { 'cache-control': 'no-store' } })

export async function GET(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json(
      { configured: false, messages: [], hint: 'Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to enable persistent chat.' },
      { status: 200 },
    )
  }
  const me = requireSession(req)
  if (!me) return unauthorized()
  try {
    await ensureChatSchema()
    const url = new URL(req.url)
    const conversationId = (url.searchParams.get('conversationId') ?? '').trim()
    if (!conversationId) {
      return NextResponse.json({ error: 'conversationId query param required' }, { status: 400 })
    }
    // The query itself only returns rows of conversations the caller belongs to. A conversation that
    // belongs to someone else looks exactly like one that does not exist.
    if (!(await getConversationFor(conversationId, me))) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    const messages = await listMessages(conversationId, me)
    return jsonWithEtag(req, { configured: true, messages }, { privateData: true })
  } catch {
    return NextResponse.json({ error: 'Failed to list messages' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false, error: 'Turso not configured' }, { status: 503 })
  }
  const me = requireSession(req)
  if (!me) return unauthorized()
  try {
    const body = (await req.json()) as {
      id?: string
      conversationId: string
      senderAddress: string
      content: string
      createdAt?: number
      status?: string
      replyToId?: string
      paymentTx?: Record<string, unknown> | null
      signature?: string
    }
    if (!body?.id || !body?.conversationId || !body?.senderAddress || !isAddress(body.senderAddress)) {
      return NextResponse.json({ error: 'id, conversationId and a valid senderAddress are required' }, { status: 400 })
    }
    // Messages are saved under the wallet that signed in, never under an address named in the request.
    if (body.senderAddress.toLowerCase() !== me) {
      return NextResponse.json({ error: 'You can only send messages as the wallet you signed in with' }, { status: 403 })
    }
    const content = body.content ?? ''
    if (content.length > MAX_CONTENT_CHARS) {
      return NextResponse.json({ error: 'Message too long' }, { status: 413 })
    }
    await ensureChatSchema()
    // The sender must be a member of the conversation, in direct chats and in groups alike.
    if (!(await getConversationFor(body.conversationId, me))) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    const txHash = typeof body.paymentTx?.txHash === 'string' ? body.paymentTx.txHash : ''
    const createdAt = body.createdAt ?? Date.now()
    // The wallet already proved itself once when it signed in, and the session names the sender, so a
    // message needs no signature of its own. If one is attached it must still be valid for this sender.
    let authentic = true
    if (body.signature) {
      authentic = /^0x[0-9a-fA-F]+$/.test(body.signature) && await verifyChatSignature(
        {
          id: body.id, conversationId: body.conversationId, sender: body.senderAddress,
          content, createdAt, replyToId: body.replyToId, paymentTxHash: txHash || undefined,
        },
        body.signature as `0x${string}`,
      )
    }
    // 403, not 401: the browser reads a 401 as "your sign-in expired" and signs the person out.
    if (!authentic) {
      return NextResponse.json({ error: 'Message signature is invalid' }, { status: 403, headers: { 'cache-control': 'no-store' } })
    }
    // A payment card claims a transaction, so that transaction must really come from the sender. A transaction the
    // node does not show yet is not refused: the browser is told to send the card again in a few seconds.
    if (txHash) {
      const check = await verifyPaymentCard(txHash, body.senderAddress)
      if (check === 'mismatch') {
        return NextResponse.json({ error: 'Payment card does not match a transaction from this wallet' }, { status: 403, headers: { 'cache-control': 'no-store' } })
      }
      if (check === 'retry') {
        return NextResponse.json(
          { error: 'This payment is not visible on Arc yet. It will be sent again shortly.', retry: true },
          { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '3' } },
        )
      }
    }
    await insertMessage({
      id: body.id,
      conversationId: body.conversationId,
      senderAddress: body.senderAddress,
      content,
      createdAt,
      status: body.status ?? 'sent',
      replyToId: body.replyToId,
      paymentTx: body.paymentTx ?? null,
      signature: body.signature,
    })
    return NextResponse.json({ ok: true, id: body.id })
  } catch {
    return NextResponse.json({ error: 'Failed to save message' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  if (!isTursoConfigured()) {
    return NextResponse.json({ configured: false }, { status: 503 })
  }
  const me = requireSession(req)
  if (!me) return unauthorized()
  try {
    const body = (await req.json()) as { txHash?: string; status?: string }
    if (!body?.txHash || !body?.status) {
      return NextResponse.json({ error: 'txHash and status required' }, { status: 400 })
    }
    const n = await updatePaymentStatus(body.txHash, body.status, me)
    if (n === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Failed to update payment status' }, { status: 500 })
  }
}
