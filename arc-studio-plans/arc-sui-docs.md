## Implementation Plan: Document the Arc to Sui route

Add an "Arc to Sui" section (id arc-to-sui) to the bridge-integration docs page in src/site/docs/content/integrations.ts, update the stale "Three ways to bridge" tab table to the current two tabs (Best route and Circle CCTP), and add a short Sui line to the Circle products page.

Content: CCTP V2 Standard Transfer, Arc domain 26 to Sui domain 8; needs an Arc wallet and a Sui wallet with at least 0.02 SUI; Sui wallets detected automatically through the Wallet Standard (Slush web wallet in a normal phone browser, Phantom/Backpack/Nightly via desktop extension or their in-app browsers); steps; safety (simulation, exact approval, saved burn and resume, SUI check); limits (Arc to Sui only); a small values table (Arc domain, Sui domain, Arc TokenMessengerV2, Sui mainnet USDC type, Iris URL) linking to Circle's Sui packages page and naming src/lib/suiCctp.ts; a rollout callout to remove when the flag is on.

Test: section exists, mentions 26, 8 and Standard Transfer, links to Circle's Sui packages page, no testnet value or sandbox. Typecheck, lint and tests pass.
