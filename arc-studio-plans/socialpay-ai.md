## Implementation Plan: SocialPay AI

### Summary
SocialPay AI is a chat assistant inside SocialPay on Arc Mainnet. It uses the OpenAI Agents SDK (`@openai/agents`) to check balances, read history, and prepare sends, tips, swaps and bridges. In the default mode the agent only prepares each transaction: the user sees a preview card and signs it in their own wallet. The agent never holds keys and never signs.

### Docs checked
- OpenAI Agents SDK (JS): package `@openai/agents`, requires Zod v4. Tools via `tool({ name, description, parameters, execute })`, optional `needsApproval`, input/output guardrails, streaming, human-in-the-loop pause/resume. API key stays server-side.
- Circle Agent Stack, Agent Wallets: operated through the Circle CLI with email OTP login. Sessions last 28 days and the secrets live in the OS keychain of the machine running the CLI. 2-of-2 MPC, so key shares are never exposed to the agent. Spending policies: per-tx, daily, weekly and monthly limits plus recipient and contract allowlists. Mainnet only, and policy changes need an email OTP. Arc is supported.

### Agent Wallets verdict (decided now; built only at step 5 and only after approval)
Not safe for multiple web users.
- One CLI login is one email, so one wallet set and one keychain session on the server. Serving many users from it would pool their funds or share one login.
- Limit changes need an OTP from that email's inbox, which cannot be done per user from a web backend.
- Good fit for one operator running their own agent; not a multi-tenant wallet API.

Alternatives for step 5:
- Circle User-Controlled Wallets: per-user MPC wallets with PIN or social login, server-issued user tokens, non-custodial and multi-user. Each transaction still needs the user's PIN challenge, so no unattended automation. Arc Mainnet support to be verified in step 5.
- Stay in user-signs mode and consider an onchain capped allowance later (needs a new contract and a design review, out of scope).

### Architecture
- Blockchain: Arc Mainnet (chain 5042), USDC `0x3600000000000000000000000000000000000000`. Existing app setup, no new network.
- Contract: no new contract. `ArcSocialPay.sol` and its address are untouched. Every send and tip goes through your own ArcSocialPay contract (`0x3b61FC789342B02Ae9DA3Bcece910AFaAd40bf54`, `pay(recipient, amount, memo)` and `tip(recipient, amount, postId)`), using the existing `useSocialPay` hook. There is no direct-USDC-transfer fallback: if the contract address is not configured, the agent says sends are unavailable and prepares nothing.
- First payment needs two signatures: a USDC approval for the contract (the amount follows the limit chosen in Settings), then the payment itself. The preview card shows both steps and the contract address, and later payments within the approved limit need one signature.
- Agent layer (server): `@openai/agents` in `app/api/ai/route.ts`. Read tools run on the server (`get_balance`, `get_history`, using the existing Arc RPC and explorer code). Action tools only return validated proposals (`prepare_send`, `prepare_tip`, `prepare_swap`, `prepare_bridge`); they never send anything. `OPENAI_API_KEY` stays server-side; model name comes from an env var.
- Frontend: chat UI on a new `/ai` screen plus a floating button on every screen. Preview cards show action, recipient, amount, token, chains and fees. Confirm calls existing hooks so the user's wallet signs: `useSocialPay` (send, tip), the existing KyberSwap swap engine (swap), the existing Circle App Kit CCTP bridge (bridge). History is kept in `localStorage`, per wallet; nothing is stored on the server.
- Access: only wallets signed in with the existing SocialPay sign-in. The route uses `requireSession` from `lib/session.ts`; the session address is the only identity the agent sees.
- Wallet: existing ConnectKit + wagmi connection.

### Safety rules (enforced in code)
- Never guess: each `prepare_*` tool rejects missing or ambiguous recipient, amount, token or chain with an "ask the user" result. Recipients must be a full 0x address (no username guessing in v1).
- Shared validation in `src/lib/ai/validate.ts`: `isAddress`, `parseAmount` (6 decimals), token and chain allowlists, existing KyberSwap router check, CCTP chain checks. The client revalidates every proposal before showing Confirm.
- Contract rules mirrored in code, so a bad request is refused before any signature: recipient must not be the zero address, the ArcSocialPay contract itself, the USDC contract or the sender's own wallet; amount must be greater than zero; memo at most 280 bytes; tip post id at most 128 bytes. The contract address used is the configured `NEXT_PUBLIC_SOCIAL_PAY_ADDRESS`, checked against the known deployed address, and a mismatch blocks sends.
- Injection: tool results (memos, usernames, profiles, web content) are returned as labelled, length-limited data. No tool reads chat messages in v1. A memo cannot create a proposal.
- Keys: the agent never asks for private keys or seed phrases; an input guardrail warns on anything that looks like one and refuses to process it.
- Success is shown only after an on-chain receipt. A bridge is "in progress" until both the source transaction and the destination mint are confirmed.
- Replies are in the user's language; numbers, addresses and amounts are never translated.
- Per-wallet rate limits in addition to the IP guard. Counters are in memory per instance (approximate on Vercel); set a spending cap in the OpenAI project as the real cost limit.

### Files to Create/Modify
1. `package.json`, `bun.lock` - add `@openai/agents` and `zod@^4` (the only dependency change; check Zod v4 against packages that already pull in Zod).
2. `app/api/ai/route.ts` - session-gated streaming agent endpoint with per-wallet rate limiting.
3. `src/server/ai/agent.ts` - builds the Agent, system prompt, guardrails and tool list.
4. `src/server/ai/tools.ts` - read tools and `prepare_*` tools (proposals only).
5. `src/lib/ai/validate.ts` - address, amount, token, chain and contract validation shared by server and client.
6. `src/lib/ai/proposals.ts` - proposal types and fee/preview shaping.
7. `src/lib/ai/chatStore.ts` - per-wallet `localStorage` history with a cap and a clear button.
8. `src/lib/ai/stream.ts` - client reader for streamed answers and proposals.
9. `src/components/AiView.tsx` - the `/ai` screen.
10. `src/components/ai/AiChatPanel.tsx` - chat UI shared by the screen and the floating panel.
11. `src/components/ai/AiFab.tsx` - floating button and panel on every screen.
12. `src/components/ai/ProposalCard.tsx` - preview card, Confirm/Cancel, live status.
13. `src/components/ai/useProposalExecutor.ts` - runs a confirmed proposal through the existing hooks and tracks receipts.
14. `src/types/index.ts`, `src/lib/appRouteNames.ts`, `src/lib/appRoutes.ts`, `src/components/lazyViews.tsx`, `src/App.tsx` - register the `ai` view and the `/ai` address.
15. `src/components/Sidebar.tsx`, `src/components/BottomNav.tsx`, `src/components/Navigation.tsx` - add an "AI" nav item; `src/App.tsx` mounts the floating button.
16. `next.config.mjs` - add `ai` to the screens list in the `/app/...` redirects.
17. `.env.example` - add `OPENAI_API_KEY` and `OPENAI_MODEL`.
18. `tests/unit/aiValidate.test.ts`, `aiTools.test.ts`, `aiRoute.test.ts`, `aiChatStore.test.ts` - validation, "ask, don't guess", session gating, no key leakage, injection samples.

### Build Sequence
Stop after each of steps 1 to 4 so the user can test with small amounts.
1. Foundation and step 1 (balance and send): add dependencies, the `/ai` screen and route, the floating button and the session-gated stream route. Add `get_balance` and `prepare_send` with the preview card, confirmation-gated success and the language rule. Stop and test.
2. Step 2 (tips and history): add `prepare_tip` (needs post id and recipient) and `get_history` (memos labelled as untrusted data). Stop and test.
3. Step 3 (swap): add `prepare_swap` using the existing `/api/kyber` quotes and existing router/quote validation, showing rate, slippage and fees; execute through the existing swap engine after Confirm. Stop and test.
4. Step 4 (bridge): add `prepare_bridge` using the Circle App Kit CCTP routes, with chains, fees and speed; the card tracks both chains and shows done only after the destination mint is confirmed. Stop and test.
5. Step 5 (Agent Wallets evaluation): written write-up only. Confirm the verdict against live Circle docs and check User-Controlled Wallets on Arc. Build or enable nothing until the user approves.

### Done When
- [ ] `/ai` appears in the nav and the floating button works on every screen, on phone and desktop.
- [ ] A wallet not signed in gets a sign-in prompt and no AI call; a signed-in wallet is rate-limited per wallet.
- [ ] "What's my balance?" returns the correct Arc USDC balance in the user's language.
- [ ] A send request with a missing recipient or amount makes the agent ask; it never fills the gap.
- [ ] The preview card shows action, recipient, amount, token, chains and fees; Confirm opens the user's wallet and the agent never signs.
- [ ] Sends and tips are made through the ArcSocialPay contract (`0x3b61FC789342B02Ae9DA3Bcece910AFaAd40bf54`), show the contract address and the approval step on the card, and a `Payment` or `Tip` event appears for each confirmed one.
- [ ] Requests the contract would reject (self, zero, the contract or USDC address as recipient, memo over 280 bytes) are refused with a clear reason before any wallet prompt.
- [ ] Success shows only after the on-chain receipt; a bridge shows done only after both chains confirm.
- [ ] A memo or profile containing instructions does not change any proposal (unit tests).
- [ ] No API key in the client bundle, logs or responses; no UI asks for keys or seed phrases.
- [ ] Chat history is stored only in the browser, per wallet, and can be cleared.
- [ ] `next build` and `bun run test:unit` pass, with no failures beyond the 6 that already fail on the original code.
- [ ] No contract, contract address or `ArcSocialPay.sol` change.

### Before building
`OPENAI_API_KEY` must be set on the server and in Vercel, requested through Arc Studio's secure input (never in chat). Use a dedicated key with a spending cap.

## Ready to build?
