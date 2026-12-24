## Implementation Plan: Remove SocialPay AI

### Summary
Remove the whole SocialPay AI feature (agent API, floating assistant, chat page, nav entry, route, OpenAI SDK, env variables, tests) from the `socialpay-landing-redesign` branch only. Wallet, payments, swaps, bridges, messaging, social features and x402 stay as they are.

### Architecture
- Blockchain: no change. Arc Mainnet code is untouched.
- Contract: none involved.
- Frontend: the `ai` view, route and floating button come out of the app shell. The remaining views keep their lazy loading and prefetch order.
- Wallet: no change (wagmi and ConnectKit as they are).
- Branch rule: work and commit only on `socialpay-landing-redesign`. `main` is not touched. Nothing is pushed.

### Files to Create/Modify
Delete (feature code):
1. `app/api/ai/route.ts` - the AI API route.
2. `src/server/ai/` (`agent.ts`, `tools.ts`, `request.ts`) - OpenAI agent, tools and request guard. `tools.ts` is the only code in `src/` that imports `zod`.
3. `src/lib/ai/` (`client.ts`, `validate.ts`, `proposals.ts`, `chatStore.ts`, `fabPlacement.ts`) - client, validation, proposals, chat store, button placement.
4. `src/components/ai/` (`AiChatPanel.tsx`, `AiFab.tsx`, `ProposalCard.tsx`, `RobotIcon.tsx`) - chat UI and floating assistant.
5. `src/components/AiView.tsx` - the AI page.
6. `src/hooks/useAiSession.ts` - AI sign-in session.
7. `src/hooks/useProposalExecutor.ts` - only the chat panel uses it.
8. `src/hooks/useFabAvoidance.ts` - only the floating assistant uses it (imports `lib/ai/fabPlacement`).
9. Tests: `tests/unit/aiRoute.test.ts`, `aiChatStore.test.ts`, `aiValidate.test.ts`, `aiFab.test.ts`, `aiTools.test.ts`.
10. `arc-studio-plans/socialpay-ai.md` - the old plan for this feature.

Edit (shared files):
11. `src/App.tsx` - drop the `AiView` and `AiFab` imports, the `case 'ai'` and the `{nav.view !== 'ai' && <AiFab />}` line.
12. `src/components/Navigation.tsx` - remove the AI nav item, `'ai'` from `MORE_ITEMS`, and the `Sparkles` import if nothing else uses it.
13. `src/components/lazyViews.tsx` - remove the `ai` loader, the `AiView` export and `'ai'` from `PREFETCH_ORDER`.
14. `src/lib/appRoutes.ts` and `src/lib/appRouteNames.ts` - remove the `ai` route entry.
15. `src/types/index.ts` - remove `'ai'` from the `NavView` union.
16. `tests/unit/appRoutes.test.ts` - remove `'ai'` from the expected segment list.
17. `app/globals.css` - remove the "SocialPay AI floating button" block (`.ai-fab`, `.ai-eye` and their keyframes).
18. `package.json` and `bun.lock` - remove `@openai/agents`. Keep `zod` (a peer dependency of `@x402/core`) and all `@x402/*` packages.
19. `.env.example` - remove `OPENAI_API_KEY`, `OPENAI_MODEL` and their comment lines. The `CHAT_SESSION_SECRET` note stays, since it is the shared wallet sign-in secret. If its text mentions AI, reword only that mention.
20. `README.md` and `AGENTS.md` - remove AI mentions, if any.

Not touched: anything x402-related, `src/lib/chatSession.ts` and `src/lib/chatAuth.ts` (shared wallet sign-in for private chat), landing page files, `main`.

### Build Sequence
1. Confirm the branch is `socialpay-landing-redesign` and the working tree has no unrelated changes (the cache file `contracts/cache/solidity-files-cache.json` stays uncommitted).
2. Delete the files in items 1-10.
3. Edit items 11-17 and 20, removing the imports, route entry, nav item and CSS block.
4. Remove `@openai/agents` with `bun remove @openai/agents`, which updates `bun.lock`. Check that `zod` and the `@x402/*` entries remain.
5. Clean `.env.example` (item 19).
6. Run `tsc --noEmit` and lint to catch leftover imports, then fix them. Check whether `Sparkles` and other icons are still used before removing their imports.
7. Search the whole repo (excluding `node_modules`, `.next`, `bun.lock` and `lib/forge-std`) for: `openai`, `OPENAI`, `@openai`, `SocialPay AI`, `AiView`, `AiFab`, `AiChatPanel`, `useAiSession`, `useFabAvoidance`, `useProposalExecutor`, `lib/ai`, `server/ai`, `components/ai`, `/api/ai`, `'ai'`, `ai-fab`. Confirm only unrelated words remain (for example "available").
8. Run the unit tests. The 6 storage tests that already fail on `main` will still fail; nothing new should fail.
9. Run `next build`, after stopping the dev server and clearing the stale `.next` folder so memory and cache do not interfere. Restart the dev server afterwards.
10. Load `/`, `/home`, `/docs`, `/terms` and `/privacy` against the dev server and confirm they return 200, and that `/api/ai` now returns 404.
11. Commit on the branch with a clear message. Do not push.

### Done When
- [ ] No file, import, route, nav item, API route, CSS or env variable for SocialPay AI remains (the repo-wide search in step 7 finds none).
- [ ] `@openai/agents` is gone from `package.json` and `bun.lock`; `zod` and all `@x402/*` packages remain.
- [ ] Typecheck and lint pass.
- [ ] Unit tests pass apart from the 6 storage tests that already fail on `main`.
- [ ] `next build` succeeds.
- [ ] The app still shows Pay, Swap, Bridge, Messages, Explore, Activity, Notifications, Profile, Analytics and Settings, and `/api/ai` returns 404.
- [ ] The change is committed on `socialpay-landing-redesign`, `main` is unchanged, and nothing is pushed.

## Ready to build?
