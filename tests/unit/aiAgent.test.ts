// The Gemini agent loop. The client here is a test double with the same shape as the SDK's responses; it exists only
// so the loop can be checked without the network. A real answer needs a real GEMINI_API_KEY.
import { afterEach, describe, expect, test } from 'bun:test'
import type { Content } from '@google/genai'
import { DEFAULT_MODEL, FALLBACK_MODEL, INSTRUCTIONS, aiConfigured, aiModel, runAgent, toContents, type GeminiClient, type GeminiResponse } from '../../src/server/ai/agent'
import { AI_TOOLS, type AiContext } from '../../src/server/ai/tools'

const ME = '0x180D51df0C75495303095DF858874fCCBe487c61' as const
const BOB = '0xff69c7Bcd38cA45D804c285b551C4988fB74463f'
const ctx = (): AiContext => ({ address: ME, proposals: [] })

interface Seen { model: string; contents: Content[]; system?: string; toolNames: string[] }

/** Answers with the scripted responses in order and records what it was sent. */
function scripted(responses: GeminiResponse[]) {
  const seen: Seen[] = []
  let i = 0
  const client: GeminiClient = {
    models: {
      async generateContent(p) {
        seen.push({
          model: p.model,
          contents: structuredClone(p.contents),
          system: p.config?.systemInstruction,
          toolNames: (p.config?.tools?.[0]?.functionDeclarations ?? []).map((d) => d.name ?? ''),
        })
        const r = responses[i++]
        if (!r) throw new Error('script ran out')
        return r
      },
    },
  }
  return { client, seen }
}

const saved = { key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL }
afterEach(() => {
  if (saved.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = saved.key
  if (saved.model === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = saved.model
})

describe('configuration', () => {
  test('is on only when GEMINI_API_KEY is set, and uses the verified Flash model unless overridden', () => {
    delete process.env.GEMINI_API_KEY
    delete process.env.GEMINI_MODEL
    expect(aiConfigured()).toBe(false)
    process.env.GEMINI_API_KEY = 'AIzaSyTest'
    expect(aiConfigured()).toBe(true)
    expect(aiModel()).toBe('gemini-3.8-flash')
    expect(DEFAULT_MODEL).toBe('gemini-3.8-flash')
    process.env.GEMINI_MODEL = 'gemini-3.6-flash'
    expect(aiModel()).toBe('gemini-3.6-flash')
  })
  test('without a key the real client is never created', async () => {
    delete process.env.GEMINI_API_KEY
    await expect(runAgent([{ role: 'user', content: 'hi' }], ctx())).rejects.toThrow('not_configured')
  })
})

describe('conversation history', () => {
  test('starts with the user, takes turns, and joins neighbours with the same role', () => {
    const c = toContents([
      { role: 'assistant', content: 'old answer' },
      { role: 'user', content: 'one' },
      { role: 'user', content: 'two' },
      { role: 'assistant', content: 'reply' },
      { role: 'user', content: 'three' },
    ])
    expect(c.map((x) => x.role)).toEqual(['user', 'model', 'user'])
    expect(c[0].parts?.[0]).toEqual({ text: 'one\n\ntwo' })
    expect(c[1].parts?.[0]).toEqual({ text: 'reply' })
  })
})

describe('agent loop', () => {
  test('a plain answer: one call with the system prompt, the model name and the real tool list', async () => {
    delete process.env.GEMINI_MODEL
    const { client, seen } = scripted([{ text: 'Hello! How can I help?' }])
    const out = await runAgent([{ role: 'user', content: 'Hi' }], ctx(), client)
    expect(out).toBe('Hello! How can I help?')
    expect(seen.length).toBe(1)
    expect(seen[0].model).toBe('gemini-3.8-flash')
    expect(seen[0].system).toBe(INSTRUCTIONS)
    expect(seen[0].toolNames).toEqual(AI_TOOLS.map((t) => t.name))
    expect(seen[0].contents).toEqual([{ role: 'user', parts: [{ text: 'Hi' }] }])
  })

  test('a tool call really runs, its real result goes back, and the model turn is kept untouched', async () => {
    const modelTurn: Content = {
      role: 'model',
      parts: [{ functionCall: { id: 'call-1', name: 'prepare_send', args: { recipient: BOB, amount: '5', memo: 'lunch' } }, thoughtSignature: 'sig-abc' } as never],
    }
    const { client, seen } = scripted([
      { functionCalls: [{ id: 'call-1', name: 'prepare_send', args: { recipient: BOB, amount: '5', memo: 'lunch' } }], candidates: [{ content: modelTurn }] },
      { text: 'Your payment preview is ready.' },
    ])
    const c = ctx()
    const out = await runAgent([{ role: 'user', content: 'send 5 USDC to bob' }], c, client)
    expect(out).toBe('Your payment preview is ready.')
    // the proposal comes from the tool, not from anything the model wrote
    expect(c.proposals.length).toBe(1)
    expect(c.proposals[0]).toMatchObject({ kind: 'send', recipient: BOB, amountRaw: '5000000' })
    // second request: user turn, the model's own turn (with its signature), then the real tool result
    const second = seen[1].contents
    expect(second.map((x) => x.role)).toEqual(['user', 'model', 'user'])
    expect(JSON.stringify(second[1])).toContain('sig-abc')
    const reply = second[2].parts?.[0]?.functionResponse
    expect(reply?.name).toBe('prepare_send')
    expect(reply?.id).toBe('call-1')
    expect((reply?.response as { status: string }).status).toBe('prepared')
  })

  test('a missing detail is returned to the model as "needs_input", and nothing is prepared', async () => {
    const { client, seen } = scripted([
      { functionCalls: [{ name: 'prepare_send', args: { amount: '5' } }] },
      { text: 'Who should receive it?' },
    ])
    const c = ctx()
    await runAgent([{ role: 'user', content: 'send 5 USDC' }], c, client)
    expect(c.proposals.length).toBe(0)
    const result = seen[1].contents[2].parts?.[0]?.functionResponse?.response as { status: string; missing: string[] }
    expect(result.status).toBe('needs_input')
    expect(result.missing).toEqual(['recipient'])
  })

  test('a tool that does not exist is refused, never run', async () => {
    const { client, seen } = scripted([
      { functionCalls: [{ name: 'send_money_now', args: { to: BOB, amount: '1000' } }] },
      { text: 'I cannot do that.' },
    ])
    const c = ctx()
    await runAgent([{ role: 'user', content: 'do it' }], c, client)
    expect(c.proposals.length).toBe(0)
    const result = seen[1].contents[2].parts?.[0]?.functionResponse?.response as { status: string }
    expect(result.status).toBe('error')
  })

  test('malformed arguments are rejected by the tool, not guessed', async () => {
    const { client, seen } = scripted([
      { functionCalls: [{ name: 'prepare_send', args: { recipient: 123, amount: { x: 1 } } }] },
      { text: 'Please give the recipient and amount.' },
    ])
    const c = ctx()
    await runAgent([{ role: 'user', content: 'send' }], c, client)
    expect(c.proposals.length).toBe(0)
    expect((seen[1].contents[2].parts?.[0]?.functionResponse?.response as { status: string }).status).toBe('rejected')
  })

  test('the loop stops after six tool rounds instead of running forever', async () => {
    const forever: GeminiResponse = { functionCalls: [{ name: 'get_balance', args: {} }] }
    const { client, seen } = scripted(Array.from({ length: 10 }, () => forever))
    // get_balance needs the network; with no wallet context it answers with an error result, which is enough here.
    await expect(runAgent([{ role: 'user', content: 'balance' }], { address: undefined as never, proposals: [] }, client)).rejects.toThrow('too_many_tool_turns')
    expect(seen.length).toBe(6)
  })

  test('provider errors pass through unchanged so the route can classify them', async () => {
    const client: GeminiClient = { models: { async generateContent() { throw Object.assign(new Error('quota'), { status: 429 }) } } }
    await expect(runAgent([{ role: 'user', content: 'hi' }], ctx(), client)).rejects.toMatchObject({ status: 429 })
  })

  test('an empty conversation is refused before any call', async () => {
    const { client, seen } = scripted([])
    await expect(runAgent([{ role: 'assistant', content: 'only me' }], ctx(), client)).rejects.toThrow('empty_conversation')
    expect(seen.length).toBe(0)
  })
})

describe('overloaded model', () => {
  const overloaded = () => Object.assign(new Error('The model is overloaded'), { name: 'ApiError', status: 503 })
  /** Fails for one model, answers for the other, and records which models were asked. */
  function modelAware(failFor: string, error: Error) {
    const asked: string[] = []
    const client: GeminiClient = {
      models: {
        async generateContent(p) {
          asked.push(p.model)
          if (p.model === failFor) throw error
          return { text: 'Hello from the fallback.' }
        },
      },
    }
    return { client, asked }
  }

  test('retries once on the fallback model when the preferred one is overloaded or times out', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyTest'
    delete process.env.GEMINI_MODEL
    for (const status of [503, 504]) {
      const { client, asked } = modelAware(DEFAULT_MODEL, Object.assign(new Error('slow'), { name: 'ApiError', status }))
      const c = ctx()
      expect(await runAgent([{ role: 'user', content: 'hi' }], c, client)).toBe('Hello from the fallback.')
      expect(asked).toEqual([DEFAULT_MODEL, FALLBACK_MODEL])
    }
  })
  test('does not retry when the problem is the key or the request', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyTest'
    delete process.env.GEMINI_MODEL
    for (const status of [400, 401, 403, 404, 429]) {
      const { client, asked } = modelAware(DEFAULT_MODEL, Object.assign(new Error('no'), { name: 'ApiError', status }))
      await expect(runAgent([{ role: 'user', content: 'hi' }], ctx(), client)).rejects.toMatchObject({ status })
      expect(asked).toEqual([DEFAULT_MODEL])
    }
  })
  test('never switches model when GEMINI_MODEL was chosen on purpose', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyTest'
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite'
    const { client, asked } = modelAware('gemini-3.5-flash-lite', overloaded())
    await expect(runAgent([{ role: 'user', content: 'hi' }], ctx(), client)).rejects.toMatchObject({ status: 503 })
    expect(asked).toEqual(['gemini-3.5-flash-lite'])
  })
  test('if the fallback fails too, the failure is reported, not hidden', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyTest'
    delete process.env.GEMINI_MODEL
    const client: GeminiClient = { models: { generateContent: () => Promise.reject(overloaded()) } }
    await expect(runAgent([{ role: 'user', content: 'hi' }], ctx(), client)).rejects.toMatchObject({ status: 503 })
  })
  test('a payment prepared in a failed first attempt is dropped before the retry', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyTest'
    delete process.env.GEMINI_MODEL
    let calls = 0
    const client: GeminiClient = {
      models: {
        async generateContent(p) {
          calls++
          if (calls === 1) {
            return { functionCalls: [{ id: 'a', name: 'prepare_send', args: { recipient: BOB, amount: '1', memo: null } }], candidates: [{ content: { role: 'model', parts: [{ functionCall: { id: 'a', name: 'prepare_send', args: { recipient: BOB, amount: '1' } } }] } }] }
          }
          if (p.model === DEFAULT_MODEL) throw overloaded()
          return { text: 'Nothing was prepared. What would you like to send?' }
        },
      },
    }
    const c = ctx()
    await runAgent([{ role: 'user', content: 'send 1 USDC' }], c, client)
    expect(c.proposals.length).toBe(0)
  })
})
