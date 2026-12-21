// @ts-nocheck
import { describe, expect, test } from 'bun:test'
import { BALANCE_TOKENS, DEFAULT_BALANCE_TOKEN, balanceToken, formatBalance, readTokenChoice, saveTokenChoice } from '../../src/lib/balanceTokens'
import { UNI_TOKENS } from '../../src/lib/uniswapArc'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('balance card tokens', () => {
  test('addresses and decimals are the Arc Mainnet ones from docs.arc.io', () => {
    const by = Object.fromEntries(BALANCE_TOKENS.map((t) => [t.symbol, t]))
    expect(by.USDC.address).toBe('0x3600000000000000000000000000000000000000')
    expect(by.EURC.address).toBe('0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1')
    expect(by.cirBTC.address).toBe('0x171A4217b86A807A64eB94757Db6849fb4bDbAA0')
    expect([by.USDC.decimals, by.EURC.decimals, by.cirBTC.decimals]).toEqual([6, 6, 8])
  })

  test('they agree with the token list the swap screens use, and none is a testnet address', () => {
    for (const t of BALANCE_TOKENS) {
      const u = UNI_TOKENS.find((x) => x.symbol === t.symbol)
      expect(u?.address.toLowerCase()).toBe(t.address.toLowerCase())
      expect(u?.decimals).toBe(t.decimals)
    }
    const testnetEurc = '0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a'.toLowerCase()
    const testnetCirBtc = '0xf0C4a4CE82A5746AbAAd9425360Ab04fbBA432BF'.toLowerCase()
    for (const t of BALANCE_TOKENS) { expect(t.address.toLowerCase()).not.toBe(testnetEurc); expect(t.address.toLowerCase()).not.toBe(testnetCirBtc) }
  })

  test('USDC and EURC show 2 decimals, cut not rounded', () => {
    expect(formatBalance(5_109_999n, balanceToken('USDC'))).toBe('5.10')
    expect(formatBalance(0n, balanceToken('EURC'))).toBe('0.00')
    expect(formatBalance(2_410_100n, balanceToken('EURC'))).toBe('2.41')
    expect(formatBalance(1_234_567_890_000n, balanceToken('USDC'))).toBe('1,234,567.89')
  })

  test('cirBTC shows up to 8 decimals without trailing zeros, at least 2', () => {
    const t = balanceToken('cirBTC')
    expect(formatBalance(0n, t)).toBe('0.00')
    expect(formatBalance(50_000_000n, t)).toBe('0.50')
    expect(formatBalance(123_456n, t)).toBe('0.00123456')
    expect(formatBalance(1n, t)).toBe('0.00000001')
    expect(formatBalance(150_000_000_001n, t)).toBe('1,500.00000001')
  })

  test('USDC is the default, and only a hand-picked token is remembered', () => {
    const s = mem()
    expect(DEFAULT_BALANCE_TOKEN).toBe('USDC')
    expect(readTokenChoice(s)).toBe('USDC')
    saveTokenChoice('EURC', s)
    expect(readTokenChoice(s)).toBe('EURC')
    saveTokenChoice('cirBTC', s)
    expect(readTokenChoice(s)).toBe('cirBTC')
    s.setItem('socialpay:balance-token:v1', 'DOGE')
    expect(readTokenChoice(s)).toBe('USDC')
    expect(readTokenChoice(null)).toBe('USDC')
  })

  test('blocked storage never throws', () => {
    const bad = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(readTokenChoice(bad)).toBe('USDC')
    expect(() => saveTokenChoice('EURC', bad)).not.toThrow()
  })
})
