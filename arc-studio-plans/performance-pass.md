## Implementation Plan: Faster, Smoother Dashboard and App

### Summary
Most of the slowness left is not drawing the screen. It's constant background work: about 10 timers polling the server and re-rendering the app, a heavy wallet code bundle, and slow round trips to Turso. This pass measures first, then removes that work in order of impact, without changing any feature.

### Architecture
- Blockchain: unchanged, Arc Mainnet. No contract changes.
- Findings from the code: constant polling (chat, social and tx history each have a 2s save timer and 4s server check, plus wallet activity scan, follows every 6s, SocialPay events poll); `useAppStore()` returns the whole store so any change re-renders every consumer; ~2 MB of wallet code (Coinbase Wallet, ConnectKit, WalletConnect) loads for everyone; `/api/health` took ~1.5s against Turso, suggesting the function region is far from the database.
- Already done, not repeated: on-demand screens, idle prefetch, small logos, no blur on phones, short animations, cacheable profile pictures.
- Approach: (1) measure on a production build; (2) cut idle work: poll only while visible, back off when nothing changed, send only what changed; (3) narrow store subscriptions; (4) shrink first load of /app and fix server latency.
- Wallet: ConnectKit stays the default; wallet options and Connect behavior must not change.

### Files to Create/Modify
1. src/lib/poller.ts: shared timer helper that pauses in hidden tabs, backs off to 30s when idle, snaps back on activity, resumes on focus.
2. src/hooks/usePersistentChat.ts, usePersistentSocial.ts, usePersistentTxHistory.ts: use the shared poller; replace 2s save timers with change-triggered batched writes.
3. src/hooks/useOnchainActivity.ts, useSocialPayEvents.ts, useFollowSync.ts, useFollowStats.ts: same helper, pause when hidden.
4. app/api/conversations, messages, posts, comments, profiles routes: support If-None-Match or a since cursor and return 304 or only changed rows.
5. src/store/appStore.ts: add useStoreSelector (useSyncExternalStore) and batch notifications.
6. src/components/Dashboard.tsx, Navigation.tsx, MessagesView.tsx, SocialFeed.tsx, NotificationsView.tsx, ProfileView.tsx: narrow selectors, React.memo on heavy list rows.
7. SocialFeed.tsx, MessagesView.tsx, ActivityView.tsx: window long lists.
8. app/providers.tsx: load the Coinbase Wallet connector only when the wallet picker opens; verify every connector still works.
9. next.config.mjs: cache headers for fonts, /tokens and /chains.
10. vercel.json or route preferredRegion: run server routes in the Turso region.
11. lib/turso.ts: cache health and schema checks for 60s and batch sequential queries.
12. tests/unit/poller.test.ts: pause when hidden, back off, resume on focus.

### Build Sequence
1. Production build; baseline Lighthouse (/ and /app), idle requests per minute, first-load JS breakdown.
2. Add poller with tests; move chat, social, history, follows, events timers onto it.
3. Conditional requests on the five polling routes and use them in hooks.
4. useStoreSelector and batched notifications; convert Dashboard, Navigation, Messages, Feed, Notifications, Profile.
5. Memoize and window long lists.
6. Lazy-load the heavy wallet connector; test every wallet option connects.
7. Move server region next to Turso; cache health and schema checks.
8. Re-measure vs baseline; typecheck, lint, unit tests.

### Done When
- [ ] Idle requests per minute on the Dashboard drop by at least 70% from baseline; hidden tabs make none.
- [ ] New messages or posts still appear within about 4s while the tab is open.
- [ ] Chat typing and long-feed scrolling stay smooth on a mid-range phone; Dashboard no longer re-renders on unrelated chat changes.
- [ ] First-load JS for /app is smaller than baseline and every wallet option still connects.
- [ ] /api/health and the conversations list respond faster than baseline.
- [ ] Lighthouse mobile performance for / and /app beats baseline.
- [ ] Typecheck, lint and unit tests pass; chat, payments, swap, bridge and notifications work as before.
