// Tools the assistant can call. Server only.
//
// Read tools look at the signed-in wallet only: they take no address from the model, so the model cannot be
// talked into reading somebody else's data. Action tools never move money: they check the request in code and,
// if it is valid, record a proposal that the browser shows as a preview card. The user's wallet signs it.
//
// Each tool has a declaration (what the model is shown) and an execute function. Arguments the model sends are
// checked with a schema before anything runs.

import { Type, type FunctionDeclaration } from '@google/genai'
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

export interface AiTool {
  name: string
  declaration: FunctionDeclaration
  execute(args: unknown, ctx: AiContext): Promise<string> | string
}

const MAX_PROPOSALS_PER_REQUEST = 3

export const getBalance: AiTool = {
  name: 'get_balance',
  declaration: {
    name: 'get_balance',
    description:
      "Read the signed-in wallet's USDC balance on Arc Mainnet. Takes no input: it always reads the wallet that is signed in. On Arc, USDC is also the gas token, and this is the single USDC balance.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  async execute(_args, ctx) {
    const owner = ctx?.address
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
}

const sendArgs = z.object({
  recipient: z.string().nullish(),
  amount: z.string().nullish(),
  memo: z.string().nullish(),
})

export const prepareSend: AiTool = {
  name: 'prepare_send',
  declaration: {
    name: 'prepare_send',
    description:
      'Prepare a USDC payment on Arc Mainnet for the user to review and sign. It does NOT send anything: the user confirms in their own wallet. ' +
      'Leave out anything the user has not clearly stated. Never guess or invent a recipient or amount. The recipient must be a full 0x address the user typed.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recipient: { type: Type.STRING, description: 'Full 0x address of the recipient exactly as the user gave it. Omit if not given.' },
        amount: { type: Type.STRING, description: 'USDC amount as a plain decimal such as "5" or "2.50". Omit if not given.' },
        memo: { type: Type.STRING, description: 'Optional short note for the payment. Omit if none.' },
      },
    },
  },
  execute(rawArgs, ctx) {
    if (!ctx?.address) return JSON.stringify({ status: 'error', reason: 'No signed-in wallet.' })
    const parsed = sendArgs.safeParse(rawArgs ?? {})
    if (!parsed.success) {
      return JSON.stringify({ status: 'rejected', reason: 'The payment details were not in a valid form.', instruction: 'Ask the user for the recipient and amount again.' })
    }
    const args = parsed.data

    const missing = missingSendFields(args)
    if (missing.length) {
      return JSON.stringify({ status: 'needs_input', missing, instruction: 'Ask the user for the missing detail. Do not guess it.' })
    }
    if (ctx.proposals.length >= MAX_PROPOSALS_PER_REQUEST) {
      return JSON.stringify({ status: 'rejected', reason: 'Too many payments in one message. Ask the user to confirm these first.' })
    }
    const built = buildSendProposal(args, ctx.address)
    if (!built.ok) {
      return JSON.stringify({ status: 'rejected', field: built.field, reason: built.reason, instruction: 'Tell the user this reason and ask for a corrected value.' })
    }
    ctx.proposals.push(built.value)
    return JSON.stringify({
      status: 'prepared',
      note: 'A preview card is now shown to the user. Nothing has been sent. The user must confirm in their wallet.',
      summary: { action: 'send', amount: built.value.amount, token: 'USDC', recipient: built.value.recipient, chain: 'Arc Mainnet' },
    })
  },
}

export const AI_TOOLS: AiTool[] = [getBalance, prepareSend]

/** Runs a tool the model asked for. Only tools in the list above can run; anything else is refused. */
export async function runTool(name: string, args: unknown, ctx: AiContext): Promise<string> {
  const tool = AI_TOOLS.find((t) => t.name === name)
  if (!tool) return JSON.stringify({ status: 'error', reason: 'That tool does not exist.' })
  try {
    return await tool.execute(args, ctx)
  } catch {
    return JSON.stringify({ status: 'error', reason: 'The tool failed. Nothing was done.' })
  }
}
