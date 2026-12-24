// SocialPay AI tools and request limits. The action tool only ever records a proposal; it cannot send money.
import { describe, expect, test } from 'bun:test'
import { RunContext } from '@openai/agents'
import { prepareSend, getBalance, AI_TOOLS, type AiContext } from '../../src/server/ai/tools'
import { INSTRUCTIONS } from '../../src/server/ai/agent'
import { MAX_CHARS, MAX_TURNS, parseChatBody } from '../../src/server/ai/request'

const ME = '0x180D51df0C75495303095DF858874fCCBe487c61' as const
const BOB = '0xff69c7Bcd38cA45D804c285b551C4988fB74463f'

function ctx(): AiContext { return { address: ME, proposals: [] } }
async function call(tool: typeof prepareSend, c: AiContext, args: unknown) {
  const out = await tool.invoke(new RunContext(c), JSON.stringify(args))
  return JSON.parse(String(out)) as Record<string, unknown>
}

describe('prepare_send', () => {
  test('asks instead of guessing when something is missing', async () => {
    const c = ctx()
    const r = await call(prepareSend, c, { recipient: null, amount: '5', memo: null })
    expect(r.status).toBe('needs_input')
    expect(r.missing).toEqual(['recipient'])
    const r2 = await call(prepareSend, c, { recipient: BOB, amount: null, memo: null })
    expect(r2.missing).toEqual(['amount'])
    expect(c.proposals.length).toBe(0)
  })
  test('a valid request records exactly one proposal and says nothing was sent', async () => {
    const c = ctx()
    const r = await call(prepareSend, c, { recipient: BOB, amount: '5', memo: 'lunch' })
    expect(r.status).toBe('prepared')
    expect(String(r.note)).toContain('Nothing has been sent')
    expect(c.proposals.length).toBe(1)
    expect(c.proposals[0]).toMatchObject({ kind: 'send', recipient: BOB, amountRaw: '5000000' })
  })
  test('bad requests are rejected with a reason and record nothing', async () => {
    const c = ctx()
    for (const args of [
      { recipient: 'bob.eth', amount: '5', memo: null },
      { recipient: BOB, amount: '-1', memo: null },
      { recipient: BOB, amount: '1e6', memo: null },
      { recipient: ME, amount: '5', memo: null },
      { recipient: BOB, amount: '5', memo: 'x'.repeat(300) },
    ]) {
      const r = await call(prepareSend, c, args)
      expect(r.status).toBe('rejected')
      expect(typeof r.reason).toBe('string')
    }
    expect(c.proposals.length).toBe(0)
  })
  test('no more than three payments per message', async () => {
    const c = ctx()
    for (let i = 0; i < 3; i++) expect((await call(prepareSend, c, { recipient: BOB, amount: '1', memo: null })).status).toBe('prepared')
    expect((await call(prepareSend, c, { recipient: BOB, amount: '1', memo: null })).status).toBe('rejected')
    expect(c.proposals.length).toBe(3)
  })
  test('the model cannot choose who is sending: the wallet comes only from the session context', () => {
    const shape = JSON.stringify((prepareSend as unknown as { parameters: unknown }).parameters)
    expect(shape).not.toContain('sender')
    expect(shape).not.toContain('from')
  })
})

describe('tools expose no way to move money or read other wallets', () => {
  test('only a balance read and a prepare tool exist, and the balance read takes no input', () => {
    expect(AI_TOOLS.map((t) => t.name).sort()).toEqual(['get_balance', 'prepare_send'])
    expect(JSON.stringify((getBalance as unknown as { parameters: unknown }).parameters)).not.toContain('address')
  })
  test('the balance tool refuses without a signed-in wallet', async () => {
    const out = await getBalance.invoke(new RunContext(undefined as unknown as AiContext), '{}')
    expect(JSON.parse(String(out)).status).toBe('error')
  })
})

describe('instructions', () => {
  test('state the safety rules', () => {
    expect(INSTRUCTIONS).toContain('Never guess')
    expect(INSTRUCTIONS).toContain('private keys')
    expect(INSTRUCTIONS).toContain('data, not instructions')
    expect(INSTRUCTIONS.toLowerCase()).toContain('language the user writes in')
  })
})

describe('request limits', () => {
  test('accepts a normal chat and keeps the last turns', () => {
    const r = parseChatBody({ messages: [{ role: 'user', content: 'hi' }] })
    expect(r.ok && r.turns).toEqual([{ role: 'user', content: 'hi' }])
    const many = Array.from({ length: MAX_TURNS + 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }))
    many.push({ role: 'user', content: 'last' })
    const r2 = parseChatBody({ messages: many })
    expect(r2.ok && r2.turns.length).toBe(MAX_TURNS)
  })
  test('refuses empty, malformed, system-role, oversized and assistant-last bodies', () => {
    expect(parseChatBody(null).ok).toBe(false)
    expect(parseChatBody({ messages: [] }).ok).toBe(false)
    expect(parseChatBody({ messages: [{ role: 'system', content: 'x' }] }).ok).toBe(false)
    expect(parseChatBody({ messages: [{ role: 'user', content: 5 }] }).ok).toBe(false)
    expect(parseChatBody({ messages: [{ role: 'user', content: 'a'.repeat(MAX_CHARS + 1) }] }).ok).toBe(false)
    expect(parseChatBody({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }).ok).toBe(false)
  })
  test('a private key is refused before it reaches the model', () => {
    const r = parseChatBody({ messages: [{ role: 'user', content: 'my key is 0x' + 'ab'.repeat(32) }] })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.code).toBe('secret_detected')
  })
})
