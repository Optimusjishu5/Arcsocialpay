// Tools the assistant can call. Server only.
//
// Read tools look at the signed-in wallet only: they take no address from the model, so the model cannot be
// talked into reading somebody else's data. Action tools never move money: they check the request in code and,
// if it is valid, record a proposal that the browser shows as a preview card. The user's wallet signs it.

import { tool, type RunContext } from '@openai/agents'
import { z } from 'zod'
import { erc20Abi } from 'viem'
import { ARC_CHAIN_ID } from '@/chains'
import { getUsdc } from '@/onchain-facts'
import { formatUsdc } from '@/onchain-money'
import { arcClient } from '../arcRpc'
import { buildSendProposal, type Proposal } from '@/lib/ai/proposals'
import { missingSendFields } from '@/lib/ai/validate'

export interface AiContext {
  /** The wallet that signed in. Comes from the verified session, never from the model or the request body. */
  address: `0x${string}`
  /** Proposals made during this request. The browser shows exactly these, not anything the model writes. */
  proposals: Proposal[]
}

const MAX_PROPOSALS_PER_REQUEST = 3

type Ctx = RunContext<AiContext> | undefined

export const getBalance = tool({
  name: 'get_balance',
  description:
    "Read the signed-in wallet's USDC balance on Arc Mainnet. Takes no input: it always reads the wallet that is signed in. On Arc, USDC is also the gas token, and this is the single USDC balance.",
  parameters: z.object({}),
  async execute(_args, ctx: Ctx) {
    const owner = ctx?.context.address
    if (!owner) return JSON.stringify({ status: 'error', reason: 'No signed-in wallet.' })
    const usdc = getUsdc(ARC_CHAIN_ID)
    if (!usdc) return JSON.stringify({ status: 'error', reason: 'USDC is not configured.' })
    try {
      const client = await arcClient()
      const raw = await client.readContract({
        address: usdc.address as `0x${string}`,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [owner],
      })
      return JSON.stringify({ status: 'ok', token: 'USDC', chain: 'Arc Mainnet', wallet: owner, balance: formatUsdc(raw) })
    } catch {
      return JSON.stringify({ status: 'error', reason: 'The balance could not be read right now. Try again shortly.' })
    }
  },
})

export const prepareSend = tool({
  name: 'prepare_send',
  description:
    'Prepare a USDC payment on Arc Mainnet for the user to review and sign. It does NOT send anything: the user confirms in their own wallet. ' +
    'Pass null for anything the user has not clearly stated. Never guess or invent a recipient or amount. The recipient must be a full 0x address the user typed.',
  parameters: z.object({
    recipient: z.string().nullable().describe('Full 0x address of the recipient exactly as the user gave it, or null if not given.'),
    amount: z.string().nullable().describe('USDC amount as a plain decimal such as "5" or "2.50", or null if not given.'),
    memo: z.string().nullable().describe('Optional short note for the payment, or null.'),
  }),
  execute(args, ctx: Ctx) {
    const state = ctx?.context
    if (!state) return JSON.stringify({ status: 'error', reason: 'No signed-in wallet.' })

    const missing = missingSendFields(args)
    if (missing.length) {
      return JSON.stringify({ status: 'needs_input', missing, instruction: 'Ask the user for the missing detail. Do not guess it.' })
    }
    if (state.proposals.length >= MAX_PROPOSALS_PER_REQUEST) {
      return JSON.stringify({ status: 'rejected', reason: 'Too many payments in one message. Ask the user to confirm these first.' })
    }
    const built = buildSendProposal(args, state.address)
    if (!built.ok) {
      return JSON.stringify({ status: 'rejected', field: built.field, reason: built.reason, instruction: 'Tell the user this reason and ask for a corrected value.' })
    }
    state.proposals.push(built.value)
    return JSON.stringify({
      status: 'prepared',
      note: 'A preview card is now shown to the user. Nothing has been sent. The user must confirm in their wallet.',
      summary: { action: 'send', amount: built.value.amount, token: 'USDC', recipient: built.value.recipient, chain: 'Arc Mainnet' },
    })
  },
})

export const AI_TOOLS = [getBalance, prepareSend]
