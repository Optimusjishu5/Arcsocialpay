// Read-only check: builds the Arc to Sui mint transaction with a dummy message and runs Sui's simulation on MAINNET.
// Nothing is signed or sent. The simulation should fail inside CCTP's attestation check. A failure that mentions a
// missing package, object or type means one of the ids in src/lib/suiCctp.ts is wrong.
import { buildMintTransaction, createSuiClient } from '../src/lib/suiMint'
import { SUI_CCTP } from '../src/lib/suiCctp'

const sender = '0x' + '11'.repeat(32)
const tx = buildMintTransaction({ message: '0x' + '00'.repeat(116), attestation: '0x' + '00'.repeat(65), sender })
const client = createSuiClient()

// Every package and shared object must exist on mainnet.
const ids = [SUI_CCTP.mtV2PackageId, SUI_CCTP.tmmV2PackageId, SUI_CCTP.handlerPackageId, SUI_CCTP.cctpExtensionsPackageId, SUI_CCTP.mtV2StateId, SUI_CCTP.tmmV2StateId, SUI_CCTP.handlerStateId, SUI_CCTP.treasuryId]
const found = await client.core.getObjects({ objectIds: ids })
let missing = 0
found.objects.forEach((o, i) => {
  const ok = !(o instanceof Error)
  if (!ok) missing++
  console.log(`${ok ? 'found  ' : 'MISSING'} ${ids[i]}`)
})

const res = await client.core.simulateTransaction({ transaction: tx, include: { effects: true }, checksEnabled: false })
const failed = res.$kind !== 'Transaction'
const reason = failed ? JSON.stringify(res.FailedTransaction?.status?.error ?? res.FailedTransaction?.status ?? res.$kind) : 'succeeded (unexpected for a dummy message)'
console.log('Simulation:', failed ? 'failed as expected' : reason)
console.log('Reason:', reason.slice(0, 400))
if (missing > 0) { console.error(`${missing} id(s) not found on mainnet.`); process.exit(1) }
