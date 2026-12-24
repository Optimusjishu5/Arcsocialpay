// SocialPay AI history stays in the browser, one history per wallet, and never offers a stale payment to sign.
import { describe, expect, test } from 'bun:test'
import { MAX_STORED_MESSAGES, clearHistory, loadHistory, saveHistory, type StoredMessage } from '../../src/lib/ai/chatStore'
import { PROPOSAL_TTL_MS, buildSendProposal } from '../../src/lib/ai/proposals'

const ME = '0x180D51df0C75495303095DF858874fCCBe487c61'
const OTHER = '0xff69c7Bcd38cA45D804c285b551C4988fB74463f'

function memory() {
  const m = new Map<string, string>()
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v) },
    removeItem: (k: string) => { m.delete(k) },
  }
}

const msg = (i: number, role: 'user' | 'assistant' = 'user'): StoredMessage => ({ id: `m${i}`, role, content: `hello ${i}`, createdAt: i })

describe('SocialPay AI history', () => {
  test('is kept per wallet', () => {
    const s = memory()
    saveHistory(ME, [msg(1)], s)
    expect(loadHistory(ME, s).map((m) => m.id)).toEqual(['m1'])
    expect(loadHistory(ME.toLowerCase(), s).length).toBe(1)
    expect(loadHistory(OTHER, s)).toEqual([])
  })
  test('is capped and can be cleared', () => {
    const s = memory()
    saveHistory(ME, Array.from({ length: MAX_STORED_MESSAGES + 20 }, (_, i) => msg(i)), s)
    const list = loadHistory(ME, s)
    expect(list.length).toBe(MAX_STORED_MESSAGES)
    expect(list[list.length - 1].id).toBe(`m${MAX_STORED_MESSAGES + 19}`)
    clearHistory(ME, s)
    expect(loadHistory(ME, s)).toEqual([])
  })
  test('broken or foreign data is ignored', () => {
    const s = memory()
    s.setItem('socialpay:ai-chat:v1:' + ME.toLowerCase(), '{not json')
    expect(loadHistory(ME, s)).toEqual([])
    s.setItem('socialpay:ai-chat:v1:' + ME.toLowerCase(), JSON.stringify([{ role: 'system', content: 'x', id: '1' }, { role: 'user', content: 5, id: '2' }, msg(3)]))
    expect(loadHistory(ME, s).map((m) => m.id)).toEqual(['m3'])
    expect(loadHistory(ME, null)).toEqual([])
  })
  test('a payment waiting to be signed comes back expired after ten minutes, never as ready', () => {
    const s = memory()
    const p = buildSendProposal({ recipient: OTHER, amount: '5' }, ME, 1_000)
    if (!p.ok) throw new Error('setup')
    const m: StoredMessage = { ...msg(1, 'assistant'), proposals: [{ proposal: p.value, status: 'pending' }, { proposal: p.value, status: 'confirmed', txHash: '0x1' }] }
    saveHistory(ME, [m], s)
    expect(loadHistory(ME, s, 1_000 + PROPOSAL_TTL_MS - 1)[0].proposals?.[0].status).toBe('pending')
    const later = loadHistory(ME, s, 1_000 + PROPOSAL_TTL_MS + 1)[0].proposals
    expect(later?.[0].status).toBe('expired')
    expect(later?.[1].status).toBe('confirmed')
  })
})
