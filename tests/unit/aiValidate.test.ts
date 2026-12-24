// SocialPay AI: every payment is checked in code. These tests cover the rules the contract enforces,
// "ask, don't guess", and that a proposal can't be changed on its way to the browser.
import { describe, expect, test } from 'bun:test'
import { SOCIAL_PAY_DEPLOYED_ADDRESS } from '../../src/contracts/arcSocialPay'
import { getUsdc } from '../../src/onchain-facts'
import { buildSendProposal, isProposalExpired, revalidateProposal, PROPOSAL_TTL_MS } from '../../src/lib/ai/proposals'
import { looksLikeSecret, memoBytes, missingSendFields, parseSendAmount, validateSend } from '../../src/lib/ai/validate'

const ME = '0x180D51df0C75495303095DF858874fCCBe487c61'
const BOB = '0xff69c7Bcd38cA45D804c285b551C4988fB74463f'
const USDC = getUsdc(5042)!.address

describe('ask, never guess', () => {
  test('a missing recipient or amount is reported, a missing note is fine', () => {
    expect(missingSendFields({})).toEqual(['recipient', 'amount'])
    expect(missingSendFields({ recipient: BOB })).toEqual(['amount'])
    expect(missingSendFields({ amount: '5' })).toEqual(['recipient'])
    expect(missingSendFields({ recipient: ' ', amount: '' })).toEqual(['recipient', 'amount'])
    expect(missingSendFields({ recipient: BOB, amount: '5', memo: null })).toEqual([])
  })
})

describe('amounts', () => {
  test('plain USDC numbers with up to 6 decimals are exact', () => {
    const ok = parseSendAmount('2.50')
    expect(ok.ok && ok.value.raw).toBe(2_500_000n)
    const tiny = parseSendAmount('0.000001')
    expect(tiny.ok && tiny.value.raw).toBe(1n)
  })
  test('zero, negative, exponent, comma, units and extra decimals are refused', () => {
    for (const bad of ['0', '0.000000', '-5', '1e3', '1,5', '5 USDC', '$5', '.5', '5.', '1.0000001', 'abc', '']) {
      expect(parseSendAmount(bad).ok).toBe(false)
    }
  })
})

describe('recipient rules mirror the contract', () => {
  const base = { amount: '5' }
  test('a valid send checksums the address and uses the verified contract', () => {
    const r = validateSend({ ...base, recipient: BOB.toLowerCase(), memo: 'lunch' }, ME)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.recipient).toBe(BOB)
      expect(r.value.contract).toBe(SOCIAL_PAY_DEPLOYED_ADDRESS)
      expect(r.value.amountRaw).toBe(5_000_000n)
    }
  })
  test('not an address, short address, zero address', () => {
    for (const bad of ['bob', '0x123', '0x' + 'g'.repeat(40), '0x0000000000000000000000000000000000000000', '@bob']) {
      const r = validateSend({ ...base, recipient: bad }, ME)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.field).toBe('recipient')
    }
  })
  test('the contract, the USDC token and yourself are refused', () => {
    for (const bad of [SOCIAL_PAY_DEPLOYED_ADDRESS, USDC, ME, ME.toLowerCase()]) {
      expect(validateSend({ ...base, recipient: bad }, ME).ok).toBe(false)
    }
  })
  test('the note is capped at 280 bytes, counted in bytes not characters', () => {
    expect(validateSend({ ...base, recipient: BOB, memo: 'a'.repeat(280) }, ME).ok).toBe(true)
    expect(validateSend({ ...base, recipient: BOB, memo: 'a'.repeat(281) }, ME).ok).toBe(false)
    expect(memoBytes('é')).toBe(2)
    expect(validateSend({ ...base, recipient: BOB, memo: 'é'.repeat(141) }, ME).ok).toBe(false)
  })
  test('no valid sender means no payment', () => {
    expect(validateSend({ ...base, recipient: BOB }, 'nope').ok).toBe(false)
  })
})

describe('proposals', () => {
  const made = buildSendProposal({ recipient: BOB, amount: '5', memo: 'hi' }, ME, 1_000)
  test('a proposal carries the exact amount, the contract and the chain', () => {
    expect(made.ok).toBe(true)
    if (!made.ok) return
    expect(made.value).toMatchObject({ kind: 'send', amount: '5', amountRaw: '5000000', token: 'USDC', chainId: 5042, contract: SOCIAL_PAY_DEPLOYED_ADDRESS })
    expect(made.value.feeNote.length).toBeGreaterThan(0)
  })
  test('the browser accepts an untouched proposal', () => {
    if (!made.ok) throw new Error('setup')
    expect(revalidateProposal(JSON.parse(JSON.stringify(made.value)), ME).ok).toBe(true)
  })
  test('the browser refuses a proposal whose amount, recipient, contract or chain was changed', () => {
    if (!made.ok) throw new Error('setup')
    const v = made.value
    const tampered = [
      { ...v, amountRaw: '50000000' },
      { ...v, amount: '500' },
      { ...v, recipient: ME },
      { ...v, contract: BOB },
      { ...v, chainId: 1 },
      { ...v, token: 'EURC' },
      { ...v, kind: 'swap' },
    ]
    for (const t of tampered) expect(revalidateProposal(t, ME).ok).toBe(false)
    expect(revalidateProposal(null, ME).ok).toBe(false)
    expect(revalidateProposal('send 5', ME).ok).toBe(false)
  })
  test('a proposal made for one wallet is refused for another that is the recipient', () => {
    if (!made.ok) throw new Error('setup')
    expect(revalidateProposal(made.value, BOB).ok).toBe(false)
  })
  test('a preview expires after ten minutes', () => {
    expect(isProposalExpired({ createdAt: 0 }, PROPOSAL_TTL_MS)).toBe(false)
    expect(isProposalExpired({ createdAt: 0 }, PROPOSAL_TTL_MS + 1)).toBe(true)
  })
})

describe('private keys are never processed', () => {
  test('a 64-character hex key is caught, with or without 0x', () => {
    const key = 'ab'.repeat(32)
    expect(looksLikeSecret(key)).toBe(true)
    expect(looksLikeSecret('0x' + key)).toBe(true)
    expect(looksLikeSecret(`my key is ${key} please use it`)).toBe(true)
  })
  test('addresses, hashes of normal use and ordinary text are not flagged', () => {
    expect(looksLikeSecret(BOB)).toBe(false)
    expect(looksLikeSecret('send 5 USDC to ' + BOB)).toBe(false)
    expect(looksLikeSecret('what is my balance?')).toBe(false)
  })
})
