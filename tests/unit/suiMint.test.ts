import { describe, expect, test } from 'bun:test'
import { buildMintTransaction, formatSui, hasEnoughSui, hexToBytes, mintErrorMessage } from '../../src/lib/suiMint'
import { MIN_SUI_FOR_MINT, SUI_CCTP } from '../../src/lib/suiCctp'
import { browserStorage, forget, markBurned, markMinted, saveBurn, transfersFor, unfinishedFor, type KeyValueStorage } from '../../src/lib/suiTransferStore'

const SENDER = '0x' + 'cd'.repeat(32)

describe('mint transaction', () => {
  const tx = buildMintTransaction({ message: '0x0102', attestation: '0xaabb', sender: SENDER })
  const data = tx.getData()
  const calls = data.commands.map((c) => (c.MoveCall ? `${c.MoveCall.package}::${c.MoveCall.module}::${c.MoveCall.function}` : c.$kind))

  test('is four Move calls in the documented order, on the mainnet packages', () => {
    expect(calls).toEqual([
      `${SUI_CCTP.mtV2PackageId}::receive_message::receive_message`,
      `${SUI_CCTP.tmmV2PackageId}::handle_receive_message::prepare_mint`,
      `${SUI_CCTP.handlerPackageId}::handler::mint`,
      `${SUI_CCTP.tmmV2PackageId}::handle_receive_message::complete_mint`,
    ])
  })
  test('uses the native USDC type and the handler auth type', () => {
    const prepare = data.commands[1].MoveCall!
    expect(prepare.typeArguments).toEqual([SUI_CCTP.usdcType])
    const complete = data.commands[3].MoveCall!
    expect(complete.typeArguments).toEqual([SUI_CCTP.usdcType, `${SUI_CCTP.handlerPackageId}::handler::Auth`])
  })
  test('the sender is the connected Sui wallet', () => {
    expect(data.sender).toBe(SENDER)
  })
  test('refuses a bad address and bad hex', () => {
    expect(() => buildMintTransaction({ message: '0x1', attestation: '0x', sender: SENDER })).toThrow()
    expect(() => buildMintTransaction({ message: '0x01', attestation: '0x', sender: 'nope' })).toThrow()
    expect(Array.from(hexToBytes('0x0aff'))).toEqual([10, 255])
  })
})

describe('SUI gas', () => {
  test('needs at least the minimum, and an unknown balance is not enough', () => {
    expect(hasEnoughSui(MIN_SUI_FOR_MINT)).toBe(true)
    expect(hasEnoughSui(MIN_SUI_FOR_MINT - 1n)).toBe(false)
    expect(hasEnoughSui(null)).toBe(false)
    expect(formatSui(1_500_000_000n)).toBe('1.5')
    expect(formatSui(20_000_000n)).toBe('0.02')
  })
  test('plain-language errors', () => {
    expect(mintErrorMessage('Insufficient gas')).toContain('SUI')
    expect(mintErrorMessage(new Error('User rejected the request'))).toContain('cancelled')
    expect(mintErrorMessage('nonce already used')).toContain('already received')
  })
})

function memory(): KeyValueStorage {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }
}
const burn = (n: string) => ({ burnTxHash: '0x' + n.repeat(64), owner: '0xAbC' + '0'.repeat(37), suiRecipient: SENDER, amount: '1000000' })

describe('saved transfers', () => {
  test('a saved burn is unfinished until the mint is confirmed, and survives a reload', () => {
    const s = memory()
    saveBurn(s, burn('1'))
    expect(unfinishedFor(s, '0xabc' + '0'.repeat(37))?.status).toBe('submitted')
    markBurned(s, '0x' + '1'.repeat(64))
    expect(unfinishedFor(s, '0xabc' + '0'.repeat(37))?.burnTxHash).toBe('0x' + '1'.repeat(64))
    expect(unfinishedFor(s, '0xabc' + '0'.repeat(37))?.status).toBe('burned')
    markMinted(s, '0x' + '1'.repeat(64), 'DIGEST')
    expect(unfinishedFor(s, '0xabc' + '0'.repeat(37))).toBeNull()
    expect(transfersFor(s, '0xABC' + '0'.repeat(37))[0].mintDigest).toBe('DIGEST')
  })
  test('saving the same burn twice never resets it, and wallets are kept apart', () => {
    const s = memory()
    saveBurn(s, burn('2'))
    markMinted(s, '0x' + '2'.repeat(64), 'D')
    saveBurn(s, burn('2'))
    expect(transfersFor(s, burn('2').owner)[0].status).toBe('minted')
    expect(unfinishedFor(s, '0x' + '9'.repeat(40))).toBeNull()
  })
  test('forgetting removes it, and broken storage is ignored', () => {
    const s = memory()
    saveBurn(s, burn('3'))
    forget(s, '0x' + '3'.repeat(64))
    expect(transfersFor(s, burn('3').owner)).toEqual([])
    s.setItem('socialpay:arcToSui:v1', '{not json')
    expect(transfersFor(s, burn('3').owner)).toEqual([])
    expect(browserStorage()).toBeNull() // no window in the test runner
  })
})
