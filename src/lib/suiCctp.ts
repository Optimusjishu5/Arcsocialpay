// CCTP V2 values for the Arc to Sui route. MAINNET ONLY. Every value is copied from Circle's docs and is checked
// against those pages by `bun scripts/check-sui-cctp-config.ts`. Never replace one with a testnet or V1 value.
//
//   Sui packages and state objects: https://developers.circle.com/cctp/references/sui-packages
//   Arc contract addresses:         https://developers.circle.com/cctp/references/contract-addresses
//   USDC addresses:                 https://developers.circle.com/stablecoins/usdc-contract-addresses
//   Flow and Arc to Sui quickstart: https://developers.circle.com/cctp/quickstarts/transfer-usdc-sui-arc

export const CCTP_DOCS = {
  suiPackages: 'https://developers.circle.com/cctp/references/sui-packages.md',
  contractAddresses: 'https://developers.circle.com/cctp/references/contract-addresses.md',
  usdcAddresses: 'https://developers.circle.com/stablecoins/usdc-contract-addresses.md',
  quickstart: 'https://developers.circle.com/cctp/quickstarts/transfer-usdc-sui-arc.md',
} as const

/** CCTP domain ids. */
export const ARC_DOMAIN = 26
export const SUI_DOMAIN = 8

/** Arc Mainnet. */
export const ARC_CCTP = {
  chainId: 5042,
  usdc: '0x3600000000000000000000000000000000000000',
  tokenMessengerV2: '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d',
  messageTransmitterV2: '0x81D40F21F12A8F0E3252Bccb954D722d4c464B64',
} as const

/** Sui Mainnet: CCTP V2 packages and shared state objects. */
export const SUI_CCTP = {
  network: 'mainnet',
  chain: 'sui:mainnet',
  grpcUrl: 'https://fullnode.mainnet.sui.io:443',
  mtV2PackageId: '0x16bcfcfc465f96281663a344641c017de84529370e11aa3879d0dce43ad6db87',
  mtV2StateId: '0x0c067f7d325e5b60e3179712e7783534ba1556cbb3d359d8161497e37689230c',
  tmmV2PackageId: '0xeb14978abfe93a37c5d5bf86a0623b923553a5f0e794daac7724f1e2fdbfb830',
  tmmV2StateId: '0x06fb166941cd7bc095edc019d054a753ec3f1e4c25f28f2ecc4a6cfa0a9b1167',
  handlerPackageId: '0x185ed207c4d64fc594882ab927f9f3c6ff957aad03df8a731ba64378faeeb2bf',
  handlerStateId: '0xa32de8a6dd0178fb05f662929d55cddb69a25c26bde4b83f89e36d17ead94c41',
  treasuryId: '0x57d6725e7a8b49a7b2a612f6bd66ab5f39fc95332ca48be421c3229d514a6de7',
  cctpExtensionsPackageId: '0x194c593691aed72b23b967cacad967a93c0b17ff98180d417e91ac503ce3597d',
  /** Native USDC on Sui mainnet. */
  usdcType: '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC',
  /** Sui system objects used by the mint transaction. */
  clockId: '0x6',
  denyListId: '0x403',
} as const

/** Circle's attestation service, mainnet. Version 2 only. */
export const IRIS_API_URL = 'https://iris-api.circle.com'

/** Standard Transfer: waits for finality on Arc, and the documented fee for Arc to Sui is 0. */
export const MIN_FINALITY_STANDARD = 2000

/** USDC has 6 decimals on both chains. */
export const USDC_DECIMALS = 6

/**
 * The least SUI the Sui wallet should hold before the burn starts. Minting on Sui costs gas, and a transfer that
 * burns but cannot mint is stuck until SUI arrives. 0.02 SUI is well above a normal CCTP mint.
 */
export const MIN_SUI_FOR_MINT = 20_000_000n // MIST (1 SUI = 1,000,000,000 MIST)

export const arcExplorerTx = (hash: string) => `https://explorer.arc.io/tx/${hash}`
export const suiExplorerTx = (digest: string) => `https://suiscan.xyz/mainnet/tx/${digest}`
export const irisMessageUrl = (burnTxHash: string) => `${IRIS_API_URL}/v2/messages/${ARC_DOMAIN}?transactionHash=${burnTxHash}`
