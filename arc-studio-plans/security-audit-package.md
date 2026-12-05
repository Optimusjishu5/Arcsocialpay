## Implementation Plan: SocialPay Security Hardening and Audit Package

### Summary
Close the app-side gaps a reviewer would flag, build a clean audit package for the ArcSocialPay contract, and prepare the Security docs and landing wording for the finished audit. Docs wording stays unchanged until the user supplies the real report details.

### Architecture
- Blockchain: Arc Mainnet (5042). No change to the deployed contract (contracts/ArcSocialPay.sol, solc 0.8.28, paris). Additions are tests, design doc and analysis only.
- Gaps found today: POST /api/posts, /api/comments and /api/profiles need no sign-in; DELETE /api/posts needs no sign-in; likes/reposts send the whole post so text can be rewritten; POST /api/tx-history accepts any address; only tx-history has rate limiting; no security headers.
- Fix: the existing sign-in session is the only proof of who writes. Server rules: only the author creates/edits/deletes a post or comment; anyone signed in changes only their own like/repost membership, counts derived from arrays; profile rows only for the signed-in wallet and the browser sends only its own profile; tx records must involve the signed-in wallet; size limits and per-visitor and per-wallet rate limits on every write.
- Headers: nosniff, strict referrer policy, permissions policy, framing blocked in production only (Arc Studio preview must embed the app). CSP ships report-only first with a rate-limited report route; enforce after the user browses with a wallet, swap and bridge.
- Audit package in audit/: scope, commit hash, design doc, Slither results, tests and coverage, known issues.
- Wallet and frontend unchanged (ConnectKit default).

### Files to Create/Modify
1. lib/socialAuth.ts: pure who-may-change-what rules, size limits, with unit tests.
2. app/api/posts/route.ts, comments/route.ts, profiles/route.ts: session required, rules applied, rate and size limits.
3. app/api/tx-history/route.ts: session required and record must involve the signed-in wallet.
4. lib/turso.ts: getPostById, getCommentById, safe merge write for posts.
5. src/hooks/usePersistentSocial.ts, usePersistentTxHistory.ts: send writes with the session, only own profile, wait quietly when not signed in.
6. next.config.mjs and app/api/csp-report/route.ts: security headers and report route.
7. tests/unit/chatPrivacy.test.ts and new tests/unit/socialAuthRoutes.test.ts: forged post, comment, delete, like-tamper, profile and history cases.
8. audit/README.md: scope, build/test commands, commit hash, deployed address, known issues.
9. audit/ArcSocialPay-design.md: goals, actors and trust model, owner powers, storage, security table, threat model, upgrade and emergency plan, testing.
10. slither.config.json and audit/slither-report.md.
11. contracts/test/ArcSocialPay.invariant.t.sol plus mocks in contracts/test-helpers/.
12. audit/coverage.md from forge coverage.
13. Gated until report details are given: src/site/docs/content/reference.ts (security callout, FAQ), src/site/landing/Trust.tsx, src/site/SiteFooter.tsx, src/site/roadmap.ts.

### Build Sequence
1. App hardening: socialAuth rules and tests, then routes and hooks, then route-level tests; confirm normal sync between two wallets.
2. Headers: safe headers, report-only CSP, report route; check /, /app, /docs and the Arc Studio preview.
3. Slither: run, fix or document each finding, save report (record the command if it cannot be installed here).
4. Extra tests: invariants (contract USDC balance stays 0, exact sender-to-recipient movement, two-step ownership only, pause blocks tip/pay); fuzz memo/post-id limits and amounts with mock tokens (no return value, revert, fee-on-transfer, reentrant); forge coverage.
5. Design doc and audit/README.md with the frozen commit.
6. Docs wording, only after the user sends: auditor name, report URL, date, audited commit or contract address, findings with severity and status.
7. Typecheck, lint, unit tests, forge test; push, redeploy, verify live routes.

### Done When
- [ ] Forged post, comment, delete, like or profile write is refused (401/403) and normal posting, liking, commenting still sync between two wallets.
- [ ] Post, comment and profile writes have size and rate limits; tx-history writes tied to the signed-in wallet.
- [ ] New headers sent; /app, /docs and the Arc Studio preview work; CSP report route logs violations without breaking wallets.
- [ ] audit/ has design doc, Slither report, coverage summary, scope and commit hash; forge test includes new invariant and fuzz tests, all passing.
- [ ] Security docs, landing and footer wording changes only after the user provides report details, and says only what the report says.
- [ ] Typecheck, lint, unit tests and production build pass.
