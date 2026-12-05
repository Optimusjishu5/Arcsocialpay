## Implementation Plan: "Inside the app" Section

### Summary
Replace the three schematic preview cards (Dashboard, Pay, Messages) on the landing page with a new "Inside the app" section: three phone-style mockups (Swap, Bridge, Messages) with demo values and official token and chain logos. The section follows the site theme; the phone frames stay dark navy with a light screen.

### Architecture
- Blockchain: none. Static non-interactive mockups with fixed demo numbers; no wallet, RPC or contract calls.
- Contract: none.
- Frontend: src/site/landing/ProductPreview.tsx rewritten in place, keeping the ProductPreview export so Landing.tsx is unchanged; section keeps id="product".
- Theme: heading and subtext use site tokens (site-ink, site-muted). Phone frames and inner screens use fixed colors (frame dark navy, radius 32px, 1px subtle border, soft blue glow; inner screen #F6F7FB, radius 22px).
- Fonts: existing `display` class (Space Grotesk) for titles and numbers, site font for body, existing `tabnum`.
- Logos from the repo: public/tokens/usdc.png, public/tokens/eurc.png, public/chains/arc.svg, public/chains/base.svg; small round icons with fixed sizes.
- Layout: one column on mobile, three equal-height columns from lg (1024px); phones centered at about 380px in between.
- Wallet: none.

### Files to Create/Modify
1. src/site/landing/ProductPreview.tsx: Phone frame component plus SwapScreen, BridgeScreen, MessagesScreen. Header "Inside the app"; subtext "Swap, bridge, and message from one place. Preview screens use demo values."
   - Swap (label "Arc Mainnet"): You pay 100.00 with USDC pill; round blue-to-violet swap button with up/down arrows overlapping both fields; You receive 92.41 with EURC pill; Rate row "1 USDC ≈ 0.92 EURC"; "Review swap" button.
   - Bridge (label "Circle CCTP"): From card with Arc logo and "Arc", arrow, To card with Base logo and "Base"; Amount 50.00 with USDC pill; steps: green check "Burn on Arc", green check "Attestation received", grey dot "Mint on Base"; "Bridge USDC" button.
   - Messages (label "Onchain"): grey bubble "Can you cover the tickets? I'll pay you back."; navy bubble "Done. Sending 40 USDC."; light green card with green check "40.00 USDC sent" / "Settled onchain"; grey bubble "Got it. Thanks!"; rounded input "Message or send USDC…".
   - Buttons are non-interactive elements; no emoji; lucide-react icons (ArrowUpDown, Check, ArrowRight).
2. tests/unit/landingPreview.test.ts: render to static HTML; check header, subtext, key strings, the four logo files, and no emoji.

### Build Sequence
1. Rewrite ProductPreview.tsx with the shared Phone frame and Swap screen; check on dark and light pages.
2. Add Bridge and Messages screens.
3. Spacing, equal heights, 1-to-3 column layout, hover lift only when reduced motion is not requested.
4. Accessibility: each phone is a figure with a short text summary; fake screen contents hidden from screen readers.
5. Unit test, typecheck, lint.
6. Check / at about 375px and 1280px in both themes; push and promote or redeploy the newest main row in Vercel.

### Done When
- [ ] Landing shows "Inside the app" with the given subtext; old Dashboard, Pay and Messages cards are gone.
- [ ] Three phone mockups with the exact values, labels and button text.
- [ ] USDC, EURC, Arc and Base appear as small round logos from existing assets with no layout shift.
- [ ] One column on mobile, three equal-height columns on desktop, no sideways scroll at 360px.
- [ ] Heading and subtext follow dark and light mode; phone frames look the same in both.
- [ ] Mockups are non-interactive, no emoji, screen readers get a short summary.
- [ ] New test, typecheck and lint pass.
