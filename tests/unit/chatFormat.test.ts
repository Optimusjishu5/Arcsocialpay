import { describe, expect, test } from 'bun:test'
import {
  buildRequestMessage, dayLabel, feeFromReceipt, feeText, messageTime, parseRequestMessage, shortHash, usdText, withDayChips,
} from '../../src/lib/chatFormat'
import { buildRequestPath } from '../../src/utils/payRequests'
import { ALLOWED_REACTIONS, applyReaction, isAllowedReaction } from '../../lib/reactions'
import type { Message } from '../../src/types/index'

const msg = (id: string, createdAt: number): Message => ({ id, conversationId: 'c', senderAddress: '0xabc', content: id, createdAt, status: 'sent' })
const ADDR = '0x3b61FC789342B02Ae9DA3Bcece910AFaAd40bf54'

describe('day chips and times', () => {
  const now = new Date(2026, 11, 5, 12, 0).getTime()
  test('same year shows month and day, another year adds the year', () => {
    expect(dayLabel(new Date(2026, 10, 18, 9, 0).getTime(), now)).toBe('Nov 18')
    expect(dayLabel(new Date(2025, 10, 18, 9, 0).getTime(), now)).toBe('Nov 18, 2025')
  })
  test('one chip before the first message of each day', () => {
    const rows = withDayChips([
      msg('a', new Date(2026, 10, 18, 10, 12).getTime()),
      msg('b', new Date(2026, 10, 18, 10, 14).getTime()),
      msg('c', new Date(2026, 10, 19, 8, 0).getTime()),
    ], now)
    expect(rows.map((r) => r.type)).toEqual(['day', 'msg', 'msg', 'day', 'msg'])
    expect(rows[0]).toMatchObject({ label: 'Nov 18' })
    expect(rows[3]).toMatchObject({ label: 'Nov 19' })
  })
  test('time is 24-hour', () => {
    expect(messageTime(new Date(2026, 10, 18, 10, 12).getTime())).toBe('10:12')
    expect(messageTime(new Date(2026, 10, 18, 22, 5).getTime())).toBe('22:05')
  })
})

describe('payment card text', () => {
  test('short hash keeps the start and end', () => {
    expect(shortHash('0x9f2a000000000000000000000000000000000000000000000000000000c41e')).toBe('0x9f2a...c41e')
  })
  test('dollar value', () => {
    expect(usdText('0.10')).toBe('≈ $0.10')
    expect(usdText('12.345678')).toBe('≈ $12.35')
    expect(usdText('0.001')).toBe('≈ < $0.01')
    expect(usdText('')).toBe('')
  })
  test('fee text only when the receipt is known, and small fees read as under a cent', () => {
    expect(feeText(null)).toBe('')
    expect(feeText(0.004)).toBe('fee < $0.01')
    expect(feeText(0.25)).toBe('fee ≈ $0.25')
  })
  test('fee from a receipt uses 18-decimal native USDC', () => {
    // 50,000 gas at 200 gwei = 0.01 USDC
    expect(feeFromReceipt(50_000n, 200_000_000_000n)).toBeCloseTo(0.01, 6)
  })
})

describe('request and split messages', () => {
  test('a payment link in a message becomes a request', () => {
    const link = `https://socialpay.online${buildRequestPath(ADDR, '12.50', 'Dinner')}`
    const r = parseRequestMessage(buildRequestMessage('Payment request: 12.50 USDC', link))
    expect(r?.kind).toBe('request')
    expect(r?.prefill).toMatchObject({ recipient: ADDR, amount: '12.50', memo: 'Dinner' })
    expect(r?.label).toBe('Payment request: 12.50 USDC')
  })
  test('a split link is marked as a split', () => {
    const r = parseRequestMessage(buildRequestMessage('Split bill', `https://x.app${buildRequestPath(ADDR, '10', '', undefined, 'split')}`))
    expect(r?.kind).toBe('split')
  })
  test('plain text and bad links are not requests', () => {
    expect(parseRequestMessage('see you at 8')).toBeNull()
    expect(parseRequestMessage('https://x.app/?pay=0x123')).toBeNull()
    expect(parseRequestMessage('https://x.app/?other=1')).toBeNull()
  })
})

describe('reactions list', () => {
  test('only the six reactions are allowed', () => {
    expect(ALLOWED_REACTIONS.length).toBe(6)
    expect(isAllowedReaction('🙏')).toBe(true)
    expect(isAllowedReaction('💩')).toBe(false)
    expect(isAllowedReaction(null)).toBe(false)
  })
  test('one reaction per wallet, replaced or removed', () => {
    let m = applyReaction(undefined, '0xAA', '🙏')
    m = applyReaction(m, '0xBB', '🙏')
    expect(m['🙏']).toEqual(['0xaa', '0xbb'])
    m = applyReaction(m, '0xAA', '🔥')
    expect(m).toEqual({ '🙏': ['0xbb'], '🔥': ['0xaa'] })
    m = applyReaction(m, '0xbb', null)
    expect(m).toEqual({ '🔥': ['0xaa'] })
  })
})

import { paymentStatusFromReceipt } from '../../src/lib/chatFormat'

describe('payment card status', () => {
  test('a mined payment never stays on Pending, whatever was saved with the message', () => {
    expect(paymentStatusFromReceipt('success', 'pending')).toBe('confirmed')
    expect(paymentStatusFromReceipt('success', 'failed')).toBe('confirmed')
    expect(paymentStatusFromReceipt('reverted', 'pending')).toBe('failed')
  })
  test('with no receipt yet, the saved status is kept', () => {
    expect(paymentStatusFromReceipt(undefined, 'pending')).toBe('pending')
    expect(paymentStatusFromReceipt(undefined, 'confirmed')).toBe('confirmed')
  })
})
