## Implementation Plan: SocialPay internal app redesign (presentation only)

### Summary
A visual redesign of every screen behind "Launch App" (Home, Pay, Swap, Bridge, Messages and group chats, Feed/Explore, Profile, Notifications, Activity, Analytics, Settings) plus the sidebar, top bars, mobile navigation, page headers, modals and tables, so the app looks like the redesigned landing page. Only classes, styles and presentational wrappers change. No logic, API, contract, database, x402 or landing page changes, and no AI.

### Architecture
- Blockchain: untouched (Arc Mainnet, CCTP, Gateway, swap routers, Sui bridge all stay exactly as they are).
- Contract: none involved.
- Frontend: Next.js app shell in `src/App.tsx` plus lazy views in `src/components/`. Colour and surface changes go through the shared layer first (CSS tokens under `.app-root` in `app/globals.css`, `src/components/dashboard/ui.tsx`, `src/components/ui/*`), so most screens change without editing their files. Then each screen group gets layout and component styling.
- Wallet: ConnectKit, wagmi and `useArcAccount` stay as they are. Only the look of the connect button area changes.
- Branch: `socialpay-landing-redesign` only. `main` is not touched, nothing is pushed or deployed.

### Audit findings (what I read)
- **Routes** (from `src/lib/appRoutes.ts`): `/home`, `/pay` (`?mode=send|receive|request|split|batch|schedule`), `/swap`, `/bridge`, `/messages` (`?c=`), `/explore`, `/alerts`, `/activity`, `/profile` (`?a=`), `/analytics`, `/settings`, and `/?pay=0x...` payment links. All live under one persistent app layout, so screens never reload. This stays.
- **Entry:** Launch App links to `/home`, which opens the existing app (`app/(shell)/[screen]`, `AppIsland`, `root.tsx`, `App.tsx`).
- **Screens in use** (loaded by `lazyViews.tsx`): `Dashboard`, `MessagesView` (with `chat/*`), `PayView` (with `pay/*`), `SocialFeed` (Explore, with `PostCard`, `PostComposer`), `SwapView` (with `swap/*`), `BridgeView` (with `bridge/*`), `ActivityView`, `AnalyticsView`, `SettingsView` (with `settings/*`), `NotificationsView`, `ProfileView` (with `profile/*`).
- **Not used by any route (left untouched):** `GroupsView`, `CommunitiesView`, `WalletView`, `FeedView`, `Sidebar`, `TopBar`, `BottomNav`, `ExploreView`. Group chats live inside Messages. These files are dead code, so I will neither redesign nor delete them. Tell me if you want them removed separately.
- **Shared styling hooks the screens rely on:** `tone-scope` with `data-tc`, `data-tp`, `data-ti`, `data-chip` and `data-variant`, `glassCard`, `GradientIcon`, `toneVars`, and the `Button` and `Modal` components. Already redone last turn: palette, logo, navy buttons, sky cards, canvas.
- **Hard-coded colours still to replace:** the blue "active pill" in `SwapView` (`#4f6bff`), plus similar spots in `BridgeView`, `AnalyticsView`, `analytics/Charts.tsx` and `dashboard/Typewriter.tsx`.
- **Functional hotspots to treat carefully:** `PayView.tsx` (732 lines, wallet writes, pay links, refs and effects), the swap and bridge flows (real funds, CCTP, Sui wallet kit), `usePersistentChat` and the chat auth flow.

### Rules for every edit (safety)
1. Allowed: `className`, `style`, wrapper `div`s, icons, copy-neutral layout, CSS. Not allowed: hooks, state, effects, handlers, `lib/`, `store`, `hooks/`, `utils/`, `server/`, `app/api/`, `contracts/`, `scripts/`, env files, `package.json`.
2. Protected paths guard: after each stage, run `git diff --name-only <rollback tag>..HEAD` and fail if it lists anything under `src/hooks`, `src/lib`, `src/utils`, `src/server`, `src/contracts`, `src/store*`, `src/types`, `app/api`, `contracts`, `scripts`, `src/site`, `app/page.tsx`, `app/docs`, `app/terms`, `app/privacy`, `.env*`, `package.json` or `bun.lock`. The landing page and docs are therefore provably unchanged.
3. Text, labels and links stay. New visible words are limited to navigation group headings (see Open questions).
4. Per-file diff review: any changed line that contains `use`, `await`, `async`, `onClick=`, `onChange=`, `onSubmit=`, `write`, `send` or `disabled=` is read line by line to confirm it is formatting only.
5. If a visual change would need a logic change, stop and report it instead of making it.

### Files to Create/Modify (by stage; one commit per stage)
**Stage 0 - Rollback point and baseline** (no file changes)
1. Create a local tag `pre-app-redesign` on the current commit `a3ead19`.
2. Record the baseline: typecheck clean; unit tests 410 pass and the 6 storage tests that already fail on `main`; lint has 11 existing React-rule errors in `PayView`, `store.ts` and `usePersistentChat`; production build passes; all 11 routes plus `/`, `/docs`, `/terms`, `/privacy` return 200.

**Stage 1 - Design layer** (`app/globals.css`, `src/components/dashboard/ui.tsx`, `src/components/ui/*`)
2. `app/globals.css`: finish the `.app-root` system: master card, inner panel, section label, page-header block, table and row styles, segmented control, form focus rings, modal and sheet styles, skeleton shimmer, reduced-motion rules, dark counterparts.
3. `dashboard/ui.tsx`: `glassCard`, `Section`, `StatCard`, `ActionTile`, `EmptyRow` use the master card.
4. `ui/Button.tsx` (variants and sizes by class only, same props), `ui/Modal.tsx` (28px sheet, sky header strip, softer overlay), `ui/EmptyState.tsx`, `ui/TxStatusBadge.tsx`, `ui/NetworkBadge.tsx`, `ui/WalletPill.tsx`, `ui/Avatar.tsx`.
5. New `ui/PageHeader.tsx`: presentational title, subtitle and actions, with a small sky and orange illustration.

**Stage 2 - Shell and navigation** (`src/components/Navigation.tsx`, `src/App.tsx`)
6. Desktop sidebar: grouped items (primary, social, more), orange active state, wallet and network card at the bottom, theme toggle. Same `NAV_ITEMS`, same `onNavigate` and `prefetchView` handlers, same unread badge.
7. Desktop top bar: minimal, with the page title on the left and the wallet button on the right (new optional `title` prop, fed from `VIEW_TITLES` already in `App.tsx`).
8. Mobile top bar and bottom bar: floating pill bar, orange active dot, redesigned "More" sheet.
9. `App.tsx`: layout container only (content width, page fade or slide transition). The route switch and effects are untouched.

**Stage 3 - Home, Activity, Analytics**
10. `Dashboard.tsx`, `dashboard/BalanceCard.tsx`, `RecentActivity.tsx`, `TokenPill.tsx`: balance overview, quick actions, recent activity, and a stat row built only from data the screen already has (for example received and sent totals that Activity already computes). If the numbers are not already available, the tiles link to Analytics instead of adding data logic.
11. `ActivityView.tsx`, `activity/ActivityRow.tsx`, `activity/SocialPayEvents.tsx`: page header, filter chips, grouped timeline table, status badges, details.
12. `AnalyticsView.tsx`, `analytics/*`: card and chart colours move to the brand palette.

**Stage 4 - Pay**
13. `PayView.tsx`: mode tabs as a segmented control, page header, form card and layout wrappers. The wallet, validation, link and effect code is left exactly as it is.
14. `pay/RequestForm.tsx`, `SplitBillForm.tsx`, `BatchForm.tsx`, `BatchReview.tsx`, `BatchRowItem.tsx`, `ScheduleForm.tsx`, `ShareLinkBox.tsx`, `ExpirySelect.tsx`, `PayHistory.tsx`: field, row and review-table styling.

**Stage 5 - Swap and Bridge**
15. `SwapView.tsx` (brand-coloured mode switch), `swap/SwapPanel.tsx`, `TokenPicker.tsx`, `BestPriceView.tsx`, `AnyTokenView.tsx`, `CircleSwap.tsx`, `UniswapSwap.tsx`, `SwapParts.tsx`, `TokenLogo.tsx`.
16. `BridgeView.tsx`, `bridge/CctpBridge.tsx`, `LifiBridge.tsx`, `RouteBridge.tsx`, `ArcToSuiFlow.tsx`, `ChainPicker.tsx`, `KitChainPicker.tsx`, `BridgeParts.tsx`: panels, step progress and status styling. `SuiProvider.tsx` and the Sui wallet widget keep their own look.

**Stage 6 - Social**
17. `MessagesView.tsx`, `chat/ChatPanel.tsx`, `MessageBubble.tsx`, `PaymentCard.tsx`, `RequestCard.tsx`, `ReactionBar.tsx`, `ReactionChips.tsx`, `InChatPayModal.tsx`, `InChatRequestModal.tsx`: conversation list, group chats and bubbles.
18. `SocialFeed.tsx`, `PostCard.tsx`, `PostComposer.tsx`, `NotificationsView.tsx`.
19. `ProfileView.tsx`, `profile/EditProfileModal.tsx`, `FollowList.tsx`, `PhotoFrame.tsx`.

**Stage 7 - Settings**
20. `SettingsView.tsx`, `settings/ApprovalCard.tsx`, `settings/ContractCard.tsx`: account, profile, wallet, security and privacy sections as cards.

**Stage 8 - Polish and final checks**
21. Loading, empty, success and error states in `ViewSkeleton` and `app/AppLoading.tsx` to match, tablet breakpoints, reduced motion, a dark-mode pass.

### Build Sequence
1. Stage 0: tag the rollback point and run the baseline checks.
2. For each of stages 1-8, in order:
   - make the changes and review the diff against the safety rules;
   - run the protected-paths guard;
   - run `tsc --noEmit`;
   - run `oxlint` on changed files (no new errors beyond the 11 existing ones);
   - run `bun test tests/unit` (410 pass, the same 6 known failures);
   - run `next build` with the dev server stopped and `.next` cleared, then restart the dev server;
   - load every route and confirm 200;
   - commit with the stage name. Do not push.
3. If a stage cannot meet the checks, revert that stage and report instead of pushing on.
4. Final pass: full checks again, landing page and docs diff-guard, summary of what was and was not verified.

### Verification: what I can and cannot confirm
- **I can verify:** typecheck, lint, unit tests, production build, all routes return 200, protected paths and the landing page are unchanged, and server-rendered markup contains the expected elements.
- **I cannot verify here:** wallet connection, signing, real payments, swaps and bridges (they use real funds on Arc Mainnet), live messaging, and how it actually looks (the sandbox has no browser). So I will not claim functionality is preserved for those flows. Each stage ends with a short manual checklist for you (connect wallet, send a small USDC payment, create a request, split, batch, schedule, open a pay link, get a swap quote, start a bridge up to the review step, send a message, post, edit profile). Tell me which stage you've checked before I continue past it.

### Open questions (defaults if you don't answer)
- The sidebar groups would carry short headings such as "Menu", "Social" and "More". These are the only new words. Default: add them.
- Dead screens (`GroupsView`, `CommunitiesView`, `WalletView`, `FeedView`, `Sidebar`, `TopBar`, `BottomNav`, `ExploreView`) are left as is. Default: leave.
- The Dashboard stat row uses only data already loaded on the screen. Default: yes, and if it needs new logic, link to Analytics instead.

### Done When
- [ ] Every routed screen and shared component listed above is restyled in the landing page's visual language, in light mode, with dark mode kept consistent.
- [ ] The protected-paths guard shows no changes to logic, API, contract, database, env, x402, AI or landing files.
- [ ] Typecheck is clean, lint shows no new errors, unit tests give the same 410 pass and the same 6 known failures, and the production build passes.
- [ ] All 11 app routes, `/`, `/docs`, `/terms` and `/privacy` return 200, and `/api/ai` stays gone.
- [ ] Each stage is its own commit on `socialpay-landing-redesign`, rollback tag `pre-app-redesign` exists, `main` is untouched and nothing is pushed.
- [ ] You have the manual checklist for wallet, payment, swap, bridge and messaging flows, and I have not claimed those verified.

## Ready to build?
