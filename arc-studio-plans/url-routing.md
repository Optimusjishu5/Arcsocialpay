## Implementation Plan: URL-based routing for the SocialPay app

### Summary
Each screen gets its own address under `/app`, using Next.js (the framework already in use) with no hash URLs. The app keeps running as one page that never reloads between screens, so the wallet stays connected. Every way of opening a screen updates the address bar, refresh and direct links open the right screen, and back and forward work.

### Architecture
- **Router:** Next.js App Router. `/app` becomes an optional catch-all page, `app/app/[[...view]]/page.tsx`, so `/app`, `/app/swap` and the rest all open the same app shell. Unknown addresses (`/app/anything-else`, or too many segments) get a proper server redirect to `/app`.
- **Hosting:** Vercel runs the Next.js server for this app, so no `vercel.json` rewrite is needed. Confirm with a production build: every route returns 200 and an unknown one redirects.
- **Routes:** `/app` Home, then `pay`, `swap`, `bridge`, `activity`, `messages`, `explore`, `alerts` (the Notifications screen), `profile`, `analytics`, `settings`. `/app/send` and `/app/receive` open Pay in that mode. Other Pay modes appear as `/app/pay?mode=request`, `batch`, `split`, `schedule`.
- **Details in the address:** open chat `/app/messages?c=<conversation>`, someone else's profile `/app/profile?a=<address>`, a payment request `/app/pay` with amount, note and expiry in the query. Addresses are validated; only known keys are kept.
- **Single source of truth:** a new hook `useAppRoute` reads the screen from the address bar and listens for back and forward. `navigate(view, extra)` adds a history entry with the History API instead of changing React state. Nothing remounts, so the wallet and every store stay as they are.
- **Pay links:** `/?pay=0x…` keeps opening the app, then replaces the address with `/app/pay?...` (no extra history entry) so a refresh keeps the prefilled request.
- **Connect first:** no login wall exists. A screen asks to connect in place; the URL does not change, so the user stays on the requested screen after connecting.
- **UI:** active tab highlight and header title already derive from the current screen, so they follow the URL. Nav buttons stay as they are (no design change).
- **Not touched:** swap, bridge and payment logic, the design, the landing page.

### Files to Create/Modify
1. `src/lib/appRoutes.ts` (new): route table, path to screen and back, address-to-state parsing and building, with input checks.
2. `src/hooks/useAppRoute.ts` (new): reads the address bar, `navigate()` with push or replace, back/forward listener.
3. `app/app/[[...view]]/page.tsx` (new): server component with the redirect for unknown paths, rendering the client app loader. `app/app/page.tsx` is removed since the new file replaces it.
4. `app/AppIsland.tsx` (new): the client part that loads the app, moved from the old page.
5. `src/App.tsx`: replace the `nav` state and every `setNav(...)` (open chat, open profile, Pay request, notifications) with the route hook; move `?pay=` handling onto the URL.
6. `app/AppGate.tsx`: keep only the check for a `/?pay=` link.
7. `tests/unit/appRoutes.test.ts` and `tests/unit/useAppRoute.test.ts` (new): mapping, unknown paths, round trips, push, replace and back with a fake browser history.

### Build Sequence
1. Route table and tests.
2. Route hook with a fake-history test.
3. New `[[...view]]` page and island, remove the old page, production build to confirm every route returns 200 and unknown paths redirect.
4. Switch `App.tsx` to the hook; keep the existing events working (open chat, open profile, pay request, notifications).
5. Verify `/?pay=…`, refresh on each route, and back and forward in a production build.
6. Typecheck, lint, unit tests, build; list the changed files.

### Done When
- [ ] Every bottom-nav, More-menu, Home-shortcut, header-icon and in-app link changes the address bar to the route above, with no reload.
- [ ] Refreshing or pasting `/app/swap`, `/app/pay`, `/app/send`, `/app/receive` and the rest opens that screen, not a 404.
- [ ] Back and forward move between screens; active tab and header title follow the address.
- [ ] A connected wallet stays connected while switching screens and using back and forward.
- [ ] Unknown `/app/...` addresses redirect to `/app`.
- [ ] A payment link, an opened chat and someone else's profile still open correctly and survive a refresh.
- [ ] No change to design, swap, bridge or payment logic. Typecheck, lint, unit tests and the production build pass.

**Testing note:** a Vercel preview deployment cannot be created from the sandbox. After pushing, open the preview URL Vercel makes for that commit and run the short checklist: a few direct URLs, refresh, back and forward, and connecting a wallet before and after switching screens.
