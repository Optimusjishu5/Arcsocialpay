## Implementation Plan: Speed and Fluidity Across SocialPay

### Summary
Make every screen (landing, Home, Pay, Swap, Bridge, Activity, Analytics, More) load fast and update live, without changing any design, feature or logic. Three things carry most of the gain: one shared cache that shows saved data at once and refreshes it quietly, live Arc event updates over the chain's WebSocket instead of constant polling, and optimistic balances and activity that appear the moment you sign and roll back if the transaction fails.

### Architecture
- Blockchain: Arc Mainnet (5042). No contract changes. Arc documents a public WebSocket (wss://rpc.mainnet.arc.io) with eth_subscribe; open, no key. HTTP stays as backup.
- Already done earlier (not repeated): on-demand screens with idle preloading, shared timer that pauses in hidden tabs, "unchanged" server replies, narrow store subscriptions, small cached logos, lazy charts, browser balance cache, per-router quote streaming and debounce, HTTP request batching.
- Measure first: production build, Lighthouse (mobile) on / and /app, first-load JS per route, requests per minute while idle on Home.
- Shared data cache (src/lib/dataCache.ts): keyed cache for balances, token lists, chain lists, quotes, activity. Saved value shows at once (memory, then browser storage), then refreshes in the background. Concurrent identical requests share one call; newer requests cancel older ones. Retry with growing delays. Short lifetimes (balances 8 s, quotes 15 s, token lists 10 min). Last good value kept on failure with a visible Retry if nothing ever loaded. Never shows a made-up zero.
- Batched reads: add Multicall3 (0xcA11bde05977b3631167028862bE2a173976CA11, existence on Arc confirmed first) to the chain definition so wagmi batches simultaneous reads. One-off balance reads (Wallet, Posts, Circle Swap, Bridge, Home) move to the shared cache. Other-network bridge reads use that network's multicall when available.
- Live updates (src/lib/arcLive.ts): one WebSocket opened after first paint, subscribed to the wallet's USDC Transfer events and ArcSocialPay events. An event refreshes balance and activity at once and updates tx status. Polling drops to a 30 s safety check while healthy, returns to normal if the socket fails. Reconnect with backoff; closed in hidden tabs. Separate from the wallet connection and from HTTP reads.
- Optimistic transactions (src/lib/pendingLedger.ts): when a wallet returns a hash (Pay, in-chat pay, tips, swaps, bridges) the sender's balance drops immediately, activity shows Pending, existing status chips show Pending. On success: Success and balance re-read. On revert, failure or a tx the network drops (no sign after ~2 minutes): roll back, show Failed or Cancelled, toast. Incoming amounts from swaps and bridges appear only after chain confirmation.
- Swap and Bridge quotes: 300 ms debounce for fast routers (KyberSwap, Uniswap, AchSwap, Across, Relay); LI.FI keeps 900 ms. All routers in parallel; best so far shows on first answer. Answers kept 15 s, refreshed quietly. Stale and cancelled requests dropped. One failed router retries once then shows unavailable. Focusing the amount field warms connections and token lists.
- Code splitting and loading: below-the-fold landing sections load as separate pieces (target first-load JS under the current 162 kB). Heavy parts inside screens (Circle App Kit and CCTP, LI.FI and Across route logic, token picker and lists, charts) load when needed. Next screen preloads on press or hover of its tab. Preconnect hints for the Arc RPC and quote services. Coinbase Wallet connector lazy loading only if every wallet option still connects in testing.
- Images: compressed copies of the large originals in public/ (645 KB logo, tab icon, Apple icon); remaining references point to them; originals not deleted.
- Smooth interaction: view changes as low-priority updates; fixed-size skeletons; press feedback; content-visibility on long lists; transform and opacity animations only.
- Errors: one fetchJson helper (timeout, cancel, retries, clear messages); screens keep last good data with a quiet "couldn't refresh" line and Retry.
- Design, features and logic unchanged. Only visible addition: pending, success and failed status chips using existing styles.

### Files to Create/Modify
1. src/lib/dataCache.ts, src/lib/fetchJson.ts
2. src/lib/arcLive.ts, src/hooks/useArcLive.ts
3. src/lib/pendingLedger.ts
4. src/chains.ts, src/config.ts (Multicall3 and call batching, backup RPCs kept)
5. src/hooks/useArcWallet.ts, WalletView.tsx, PostCard.tsx
6. src/hooks/useSwapEngine.ts, swap/CircleSwap.tsx, BestPriceView.tsx, AnyTokenView.tsx
7. bridge/RouteBridge.tsx, CctpBridge.tsx
8. PayView.tsx, chat/InChatPayModal.tsx and the tip path
9. hooks/useOnchainActivity.ts, useTxHistory.ts, ActivityView.tsx
10. hooks/useAnalytics.ts, useSocialPayEvents.ts and other fetching hooks
11. app/layout.tsx (preconnect, compressed icons)
12. src/site/landing/*, app/page.tsx (lazy below-the-fold sections)
13. lazyViews.tsx, Navigation.tsx (preload on press or hover, low-priority view changes)
14. public/ compressed copies
15. Tests: dataCache, pendingLedger, arcLive (simulated socket), quoteCache, updates to existing tests

### Build Sequence
1. Baseline numbers; check Multicall3 exists on Arc and the WebSocket delivers Transfer events for a test wallet.
2. Shared cache and fetchJson with tests; move balances and token lists onto them.
3. Chain definition and wagmi batching; live WebSocket client with fallback.
4. Optimistic ledger wired into Pay, in-chat pay, tips, swap, bridge; tests for confirm, revert, dropped, double-submit.
5. Quote cache, cancellation and debounce for Swap and Bridge.
6. Landing splitting, image compression, preloading, preconnect.
7. Smooth interaction pass.
8. Re-measure; typecheck, lint, unit tests, production build; real small payment, swap and bridge test; push; promote or redeploy newest main in Vercel.

### Done When
- [ ] Lighthouse mobile performance on / is 90 or higher; first-load JS for / is below the 162 kB baseline.
- [ ] Tab switches show saved data instantly with skeletons only on first load; nothing shifts as data arrives.
- [ ] With a healthy WebSocket, Home makes only a few background requests a minute; a transfer to or from the wallet updates balance and activity within about 2 seconds.
- [ ] If the WebSocket fails, the app falls back to polling with no visible change except slower updates.
- [ ] After signing, balance and activity update within 100 ms as Pending, then Success, or roll back to Failed or Cancelled, in tests for Pay, tip, swap and bridge.
- [ ] Swap and Bridge show the first router's price as soon as it arrives, ignore stale answers, and a failed router shows unavailable after one retry.
- [ ] Failed loads keep the last good data with a clear message and a working Retry.
- [ ] No design, feature or logic changes; no made-up numbers; typecheck, lint, unit tests and production build pass; every wallet option still connects.

## Ready to build?
