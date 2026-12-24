// Security and transparency: same words, real contract address and links, no "no audit" note.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { Security } from '../../src/site/landing/Trust'
import { GITHUB_CONTRACT_URL, OWN_CONTRACTS, explorerAddress } from '../../src/site/links'

const html = renderToStaticMarkup(createElement(Security))
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const contract = OWN_CONTRACTS[0]

describe('Security and transparency section', () => {
  test('keeps the label and headline, with the gradient on the second line', () => {
    expect(html).toContain('id="security"')
    expect(text).toContain('Security and transparency')
    expect(text).toContain('Open source, minimal')
    expect(html).toMatch(/int-grad-text">contract, honest limits</)
  })
  test('lists the six statements word for word as checklist rows', () => {
    for (const t of [
      'Your funds stay in your wallet. The contract pulls USDC only for the payment you sign and forwards it in the same call.',
      'The ArcSocialPay contract holds no funds, charges no fees, and has no upgrade or self-destruct path.',
      'A reentrancy lock, an owner pause switch and a two-step ownership transfer protect the contract.',
      'The contract source is public, with a 75-test Foundry suite that includes invariants for USDC conservation.',
      'Amounts use exact integer math. Receipts are checked against the Arc node before they count as confirmed.',
      'Private chat data is tied to a wallet signature, never to an address typed into a request.',
    ]) expect(text).toContain(t)
    expect(html.match(/class="sec-row"/g)?.length).toBe(6)
    expect(html.match(/class="sec-check"/g)?.length).toBe(6)
  })
  test('the contract card has the real address and links', () => {
    expect(contract.address).toBe('0x3b61FC789342B02Ae9DA3Bcece910AFaAd40bf54')
    expect(text).toContain('Contract on Arc Mainnet')
    expect(text).toContain(contract.address)
    expect(html).toContain(`href="${explorerAddress(contract.address)}"`)
    expect(html).toContain(`href="${GITHUB_CONTRACT_URL}"`)
    expect(html).toContain('href="/docs/security"')
    expect(text).toContain('View on Arc Explorer')
    expect(text).toContain('Read the source')
    expect(text).toContain('Security documentation')
    for (const chip of ['Holds no funds', 'No fees', '75 Foundry tests']) expect(text).toContain(chip)
  })
  test('the contract verification block states the results, the honest label and the repository link', () => {
    expect(text).toContain('Contract verification')
    expect(text).toContain('75/75 Foundry tests passing')
    expect(text).toContain('100% line, branch and function coverage of ArcSocialPay.sol')
    expect(text).toContain('Internal verification, not an independent audit')
    expect(html).toContain('href="https://github.com/Optimusjishu5/Arcsocialpay"')
  })
  test('the no-audit note is gone', () => {
    expect(text).not.toContain('No independent audit report is published')
    expect(text).not.toContain('Start with a small amount, read the contract')
  })
  test('no emoji', () => {
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
  })
})
