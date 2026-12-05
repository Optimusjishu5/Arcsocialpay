// "How SocialPay works": same words as before, now as four numbered steps joined by a line.
import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { HowItWorks } from '../../src/site/landing/Sections'

const html = renderToStaticMarkup(createElement(HowItWorks))
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('How SocialPay works', () => {
  test('keeps the label, headline and all four steps word for word', () => {
    expect(html).toContain('id="how-it-works"')
    expect(text).toContain('How SocialPay works')
    expect(text).toContain('Four steps from')
    expect(html).toMatch(/int-grad-text">wallet to receipt</)
    for (const t of [
      'Connect your wallet', 'Use an injected wallet such as MetaMask. SocialPay asks it to switch to Arc Mainnet. Nothing is custodied.',
      'Approve once', 'Allow the ArcSocialPay contract to move USDC up to a limit you pick in Settings, or approve each payment exactly.',
      'Pay, chat or move money', 'Send USDC with a memo, tip a post, pay inside a chat, swap or bridge. You review the details before signing.',
      'See the receipt', 'Each transaction is checked against the Arc node and linked to Arc Explorer, then added to your activity.',
    ]) expect(text).toContain(t)
  })
  test('is an ordered list of four steps with numbered circles', () => {
    expect(html).toContain('<ol class="how-steps')
    expect(html.match(/class="how-step"/g)?.length).toBe(4)
    for (const n of [1, 2, 3, 4]) expect(html).toContain(`data-step="${n}"`)
    expect(html.match(/class="how-num"/g)?.length).toBe(4)
  })
  test('no emoji', () => {
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false)
  })
})
