// The last-message line of a conversation must never go back to an older message, or to nothing.
import { describe, expect, test } from 'bun:test'

const store = new Map<string, string>()
const fakeStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v) },
  removeItem: (k: string) => { store.delete(k) },
}
;(globalThis as unknown as { window: unknown }).window = { localStorage: fakeStorage, addEventListener: () => {} }
;(globalThis as unknown as { localStorage: unknown }).localStorage = fakeStorage

const { appStore, newestMessage } = await import('../../src/store/appStore')
type Message = import('../../src/types/index').Message

const A = '0xaAaAaAaaAaAaAaaAaAAAAAAAAaaaAaAaAaaAaaAa'
const B = '0xBbBbBbbBBbbBBBBBbbbBbBbbBBBBbbBbbBbBbbBb'

const msg = (id: string, conversationId: string, createdAt: number, content = id, extra: Partial<Message> = {}): Message => ({
  id, conversationId, senderAddress: A, content, createdAt, status: 'sent', ...extra,
})
const preview = (id: string) => appStore.getState().conversations.find((c) => c.id === id)?.lastMessage
const serverConv = (id: string, lastMessage?: Message) => ({ id, participants: [A, B], unreadCount: 0, createdAt: 1, isGroup: false, lastMessage })

describe('newestMessage', () => {
  test('picks the newest, skips missing ones, and keeps the earlier one on a tie', () => {
    const a = msg('a', 'c', 100)
    const b = msg('b', 'c', 200)
    const tie = msg('t', 'c', 200)
    expect(newestMessage(a, b)?.id).toBe('b')
    expect(newestMessage(b, a)?.id).toBe('b')
    expect(newestMessage(undefined, null, a)?.id).toBe('a')
    expect(newestMessage(b, tie)?.id).toBe('b')
    expect(newestMessage(undefined, null)).toBeUndefined()
    expect(newestMessage({ ...a, createdAt: Number.NaN })).toBeUndefined()
  })
})

describe('importing conversations from the server', () => {
  test('an older server preview never replaces a newer one on this device', () => {
    appStore.setActiveWallet(A)
    const conv = appStore.getOrCreateConversation(A, B)
    const sent = appStore.sendMessage(conv.id, A, 'Sent 0.1 USDC')!
    expect(preview(conv.id)?.id).toBe(sent.id)

    appStore.importConversations([serverConv(conv.id, msg('old', conv.id, sent.createdAt - 5000, 'older line'))], A)
    expect(preview(conv.id)?.id).toBe(sent.id)
  })

  test('a missing or empty server preview keeps what this device has', () => {
    appStore.setActiveWallet(A)
    const conv = appStore.getOrCreateConversation(A, '0xCcCcCcCCccCCCcCCCcCcCcCCCCCCccCcCcCCCcCc')
    const sent = appStore.sendMessage(conv.id, A, 'hello')!
    appStore.importConversations([{ ...serverConv(conv.id), participants: conv.participants }], A)
    expect(preview(conv.id)?.id).toBe(sent.id)
    appStore.importConversations([{ ...serverConv(conv.id, null as unknown as undefined), participants: conv.participants }], A)
    expect(preview(conv.id)?.id).toBe(sent.id)
  })

  test('a newer server preview does replace an older one', () => {
    appStore.setActiveWallet(A)
    const conv = appStore.getOrCreateConversation(A, '0xDdDdDdDDddDDddDDDDdDdDDDDDdDdDDDDddDdDdD')
    const mine = appStore.sendMessage(conv.id, A, 'first')!
    const theirs = msg('newer', conv.id, mine.createdAt + 5000, 'reply from them', { senderAddress: B })
    appStore.importConversations([{ ...serverConv(conv.id, theirs), participants: conv.participants }], A)
    expect(preview(conv.id)?.id).toBe('newer')
  })

  test('the newest message held on this device counts even when both previews are older', () => {
    appStore.setActiveWallet(A)
    const conv = appStore.getOrCreateConversation(A, '0xEeEeEeEEeeEEeeEEeEEeEEEEeeEEeeEEEEeEeEeE')
    const t = Date.now()
    appStore.importMessages(conv.id, [msg('m1', conv.id, t), msg('m2', conv.id, t + 3000, 'newest here')], A)
    appStore.importConversations([{ ...serverConv(conv.id, msg('stale', conv.id, t - 1000)), participants: conv.participants }], A)
    expect(preview(conv.id)?.id).toBe('m2')
  })

  test('importing older messages does not move the preview back', () => {
    appStore.setActiveWallet(A)
    const conv = appStore.getOrCreateConversation(A, '0xFfFfFfFFffFFffFFFFFFFFFFFFFfFFFFFFfFfFFF')
    const t = Date.now()
    appStore.importConversations([{ ...serverConv(conv.id, msg('top', conv.id, t + 9000, 'newest line')), participants: conv.participants }], A)
    appStore.importMessages(conv.id, [msg('x1', conv.id, t), msg('x2', conv.id, t + 100)], A)
    expect(preview(conv.id)?.id).toBe('top')
  })

  test('refreshes that alternate between an older and a newer server answer never flicker', () => {
    appStore.setActiveWallet(A)
    const conv = appStore.getOrCreateConversation(A, '0x1111111111111111111111111111111111111111')
    const t = Date.now()
    const older = msg('o', conv.id, t)
    const newer = msg('n', conv.id, t + 1000)
    const seen: number[] = []
    for (const answer of [older, newer, older, newer, older, undefined, older]) {
      appStore.importConversations([{ ...serverConv(conv.id, answer), participants: conv.participants }], A)
      seen.push(preview(conv.id)?.createdAt ?? 0)
    }
    // Never goes down once it has gone up, and never back to nothing.
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1])
    expect(seen.at(-1)).toBe(newer.createdAt)
  })
})
