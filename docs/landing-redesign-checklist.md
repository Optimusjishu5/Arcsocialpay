# Landing page ("/") content checklist

Source: `src/site/landing/*`, `src/site/SiteHeader.tsx`, `src/site/SiteFooter.tsx`, `src/site/links.ts`, `src/site/roadmap.ts`, `app/layout.tsx`, checked against https://www.socialpay.online/ (live text matches the repo).

Every line below must survive the redesign word for word.

## Page meta (app/layout.tsx, unchanged)
- Title: SocialPay | Social Payments on Arc
- Description, Open Graph and Twitter tags, canonical, Organization schema (X, GitHub, Circle partner page)

## Nav
- Brand: SocialPay (logo)
- Links: Features (/#features), Security (/#security), Roadmap (/#roadmap), Docs (/docs)
- Icon links: GitHub (https://github.com/Optimusjishu5/Arcsocialpay), X (https://x.com/SocialPayHQ), Email (mailto, only when NEXT_PUBLIC_CONTACT_EMAIL is set)
- Theme toggle
- Launch App (/home); "Launch" on small screens
- Mobile menu: Features, Security, Roadmap, Docs, GitHub, X (Twitter), Email us, Launch App

## Hero
- Badges: "Built on Arc Mainnet", "USDC-powered"
- Headline: "Social Payments. One Seamless Experience."
- Paragraph: "SocialPay brings messaging, a social feed and native USDC payments into one app on Arc. Our mission: make sending money as easy and as personal as sending a message, without giving up control of your funds."
- Animated mark with USDC, EURC and cirBTC coins
- Currently no Launch App / Docs buttons in the hero (they are in the nav)

## Circle Alliance Program card
- "Circle Alliance Program", "Certified Member", "SocialPay is a certified member of the Circle Alliance Program."
- "Verified" pill, "View certificate" link and certificate image (https://partners.circle.com/partner/socialpay)

## Inside the app (#product)
- "Inside the app", "Swap, bridge, and message from one place. Preview screens use demo values."
- Swap (Arc Mainnet): You pay 100.00 USDC, You receive 92.41 EURC, Rate "1 USDC ≈ 0.92 EURC", "Review swap"
- Bridge (Circle CCTP): From Arc, To Base, Amount 50.00 USDC, "Burn on Arc", "Attestation received", "Mint on Base", "Bridge USDC"
- Messages (Onchain): "Can you cover the tickets? I'll pay you back.", "Done. Sending 40 USDC.", "40.00 USDC sent", "Settled onchain", "Got it. Thanks!", "Message or send USDC…"
- Screen-reader summaries for each demo screen

## Key features (#features)
- Label "Key features"; title "Everything a payment needs, and a way to talk about it"; "Pay, split, chat and move money, all from your wallet."
- Payments: Send and receive USDC (/docs/send-receive-usdc), Batch and split (/docs/batch-split-payments), Requests and reminders (/docs/requests-scheduling); connector "talk about every payment"
- Social: Chat with in-chat pay (/docs/messaging-social), Social feed and tips (/docs/messaging-social), Full activity history (/docs/user-guide); connector "move money across tokens and chains"
- Swap and bridge: Swap on Arc (/docs/swap-integration), Bridge USDC with "New" badge (/docs/bridge-integration)
- All item descriptions as in `Sections.tsx`

## Integrations (#integrations)
- Label "Integrations"; title "Built on Circle and Arc, open to the best routes"
- Note: "Each integration below is used in the app today. Third-party services are labelled as such. Mentioning a service does not imply a partnership."
- Six cards: USDC, EURC and cirBTC (Circle); Circle App Kit: CCTP bridge (Circle); Circle App Kit: swap (Circle); Arc Mainnet (Arc); Uniswap v3, KyberSwap and AchSwap (Third party); LI.FI, Across and Relay (Third party)
- Link: "Read the Circle integration guide" (/docs/circle-integrations)

## Security and transparency (#security)
- Title "Open source, minimal contract, honest limits"; six security points (exact text in `Trust.tsx`)
- Contract on Arc Mainnet: ArcSocialPay, 0x3b61FC789342B02Ae9DA3Bcece910AFaAd40bf54
- Chips: Holds no funds, No fees, 75 Foundry tests
- Contract verification: 75/75 "Foundry tests passing"; 100% "line, branch and function coverage of ArcSocialPay.sol"
- "Internal verification, not an independent audit"
- Links: View the repository on GitHub, View on Arc Explorer, Read the source, Security documentation (/docs/security)
- Currently no copy button on the address

## Roadmap (#roadmap)
- Title "What exists today, and where it can go"; "Shipped items are live in the app. The next list holds goals, not dated promises."
- Shipped (Live): Payments on Arc Mainnet, ArcSocialPay contract, Messaging and social feed, Swap, Bridge, Full activity history
- Next (Goals): Circle Gateway (Up next), Escrow payments (Up next), Automated recurring payments, More bridge recognition
- Item text exactly as in `src/site/roadmap.ts`

## Community and footer
- "Community", "Build and talk with us"
- Cards: Documentation ("Guides and reference"), GitHub ("Open-source code"), Follow on X ("News and updates"), Contact ("Email the team", only when email env is set)
- Footer: "SocialPay | Built on Arc"; links Website, Arc Explorer, Circle Alliance, Terms of Service, Privacy Policy

## In your brief but NOT on the page today
These do not exist in the repo or on the live page, so I will not invent copy for them without your direction:
1. Marquee of Circle, Arc, Uniswap v3, KyberSwap, AchSwap, LI.FI, Across, Relay. I can build it from the integration names only, with the existing no-partnership note below it.
2. Big number cards ("50", "75/75", "100%", "No fees"). The facts exist (50 recipients, 75/75, 100%, no fees) but their labels would be new. I will reuse existing phrases only.
3. Hero Launch App and Docs buttons (they exist only in the nav).
4. Tabs in "Inside the app" (today three phones side by side).
5. Copy button on the contract address.
6. Section order: today the certificate card follows the hero and "Inside the app" comes before features.
