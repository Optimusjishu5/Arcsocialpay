// Checks every value in src/lib/suiCctp.ts against Circle's docs pages. Run with: bun scripts/check-sui-cctp-config.ts
// It exits with an error if a value is missing from the mainnet section of its page, or if a testnet value slipped in.
import { ARC_CCTP, CCTP_DOCS, IRIS_API_URL, SUI_CCTP } from '../src/lib/suiCctp'

async function page(url: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.text()
}

/** The text of one section, from a heading to the next heading of the same or a higher level. */
function section(md: string, heading: string): string {
  const start = md.indexOf(heading)
  if (start === -1) throw new Error(`Heading not found: ${heading}`)
  const level = heading.match(/^#+/)![0].length
  const rest = md.slice(start + heading.length)
  const next = rest.search(new RegExp(`\\n#{1,${level}} `))
  return next === -1 ? rest : rest.slice(0, next)
}

const lower = (s: string) => s.toLowerCase()
const problems: string[] = []
const need = (text: string, value: string, label: string) => {
  if (!lower(text).includes(lower(value))) problems.push(`${label}: ${value} is not on the page's mainnet section`)
}

const sui = await page(CCTP_DOCS.suiPackages)
const suiMain = section(sui, '### Mainnet')
need(suiMain, SUI_CCTP.mtV2PackageId, 'MessageTransmitterV2 package')
need(suiMain, SUI_CCTP.mtV2StateId, 'MessageTransmitterV2 state')
need(suiMain, SUI_CCTP.tmmV2PackageId, 'TokenMessengerMinterV2 package')
need(suiMain, SUI_CCTP.tmmV2StateId, 'TokenMessengerMinterV2 state')
need(suiMain, SUI_CCTP.handlerPackageId, 'StablecoinHandler package')
need(suiMain, SUI_CCTP.handlerStateId, 'StablecoinHandler state')
need(suiMain, SUI_CCTP.treasuryId, 'USDC Treasury')
need(suiMain, SUI_CCTP.cctpExtensionsPackageId, 'CctpExtensions package')

const addrs = await page(CCTP_DOCS.contractAddresses)
const main = section(addrs, '## Mainnet contract addresses')
const arcRow = (heading: string) => (section(main, heading).split('\n').find((l) => l.includes('**Arc**')) ?? '')
need(arcRow('### TokenMessengerV2'), ARC_CCTP.tokenMessengerV2, 'Arc TokenMessengerV2')
need(arcRow('### MessageTransmitterV2'), ARC_CCTP.messageTransmitterV2, 'Arc MessageTransmitterV2')
if (!/\| \*\*Arc\*\* \| 26 \|/.test(main)) problems.push('Arc is not domain 26 in the mainnet section')

const usdc = await page(CCTP_DOCS.usdcAddresses)
const usdcMain = usdc.slice(0, usdc.search(/#+\s*Testnet/i) === -1 ? undefined : usdc.search(/#+\s*Testnet/i))
need(usdcMain, SUI_CCTP.usdcType, 'Sui mainnet USDC')
need(usdcMain, ARC_CCTP.usdc, 'Arc mainnet USDC')

// No testnet values, and no sandbox attestation service.
const testnetOnly = ['0xe9678cd42a81886e18e21361088071f275105636a4d3751e1d7f255211f73bbe', '0xa1ec7fc00a6f40db9693ad1415d0c193ad3906494428cf252621037bd7117e29', '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA']
const source = JSON.stringify({ ARC_CCTP, SUI_CCTP, IRIS_API_URL })
for (const t of testnetOnly) if (lower(source).includes(lower(t))) problems.push(`A testnet value is in the config: ${t}`)
if (IRIS_API_URL.includes('sandbox')) problems.push('The attestation URL is the sandbox')

if (problems.length) {
  console.error('Config check FAILED:\n- ' + problems.join('\n- '))
  process.exit(1)
}
console.log('Config check passed: every Arc and Sui mainnet value matches Circle docs, and no testnet value is present.')
