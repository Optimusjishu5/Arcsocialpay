## Implementation Plan: Premium Chat Screen

### Summary
Redesign the SocialPay chat screen (phone first, same panel on desktop) into a flat, premium fintech look. Build the three small features the design needs: real message reactions (long-press, saved with the chat), in-chat Request and Split windows, and a payment card with a real receipt-based fee. All existing chat logic stays: sending, replying, delete for me, in-chat pay, server sync, sign-in, notifications.

### Architecture
- Blockchain: Arc Mainnet (5042). Payments still use the existing InChatPayModal and the ArcSocialPay contract. No contract changes.
- Look: scoped `.chat-ui` CSS variables. Light: page #F8F8FC, cards/bubbles #FFFFFF with 0.5px #E2E2EE border, text #14152B, secondary #6B6C85, purple #6B46E5, success #0F6E56 on #E1F5EE. Dark: background #0D0E18 with the same layout; surfaces, borders, text tuned for contrast and a lighter purple where needed. Inter added to the existing Google Fonts link, used on this screen only.
- Header: back arrow, avatar with purple ring, profile name (or short address), status line "Arc network" with the Arc logo. Badge only for wallets with a SocialPay profile (a real username). No "online" label (the app has no presence data). Outline "Pay" pill opens the existing pay window.
- Messages: date chips ("Nov 18", year only when not current), time on every message, sent bubbles purple with white text, received bubbles white, the corner nearest the sender less rounded. Reply quotes, delete for me, status ticks and failed state are kept.
- Payment card: green arrow icon, "Payment received"/"Payment sent", Confirmed/Pending/Failed badge, large "+0.10 USDC" (minus for sent), "≈ $0.10 · fee ...", short tx hash, "Arc Explorer" link. Fee comes from the receipt (gas used x gas price); shows "fee < $0.01" when small; omitted if the receipt is not available.
- Reactions (real): long-press (hover button on desktop) opens a bar with six reactions plus Reply and Delete for me. One reaction per person per message; tapping your own removes it. Chips under the bubble show emoji and count. Saved on the server, shown to both people, and work on this device when the server is off. Server: new message_reactions table, POST /api/messages/react (signed-in conversation members only, allow-listed emoji, rate limited), and listMessages returns reactions.
- Quick actions and input: chips Send (opens existing pay window), Request, Split; input bar with "+" (opens the same three), rounded field "Message or send USDC…", round purple send button.
- In-chat Request and Split (no contract change): Request (optional amount, note, expiry, same validation as the Pay screen) posts a normal chat message containing the request link; a message with a valid payment link renders as a "Payment request" card with a Pay button that opens the Pay screen filled in. Split (total and people, existing splitEqually) posts a "Split bill" card with each person's share and the same Pay button. They are ordinary messages, so they sync, notify and appear in the inbox preview.
- Wallet: unchanged (ConnectKit).

### Files to Create/Modify
1. src/components/MessagesView.tsx: keep the inbox and list, import the chat pieces.
2. src/components/chat/ChatPanel.tsx: redesigned panel (header, messages with date chips, quick actions, input bar); send/reply/delete/auto-scroll logic kept.
3. src/components/chat/MessageBubble.tsx, ReactionBar.tsx, ReactionChips.tsx.
4. src/components/chat/PaymentCard.tsx, RequestCard.tsx.
5. src/components/chat/InChatPayModal.tsx: existing modal moved, logic unchanged, restyled.
6. src/components/chat/InChatRequestModal.tsx, InChatSplitModal.tsx: reuse buildRequestPath, splitEqually, ExpirySelect and amount validation.
7. src/lib/chatFormat.ts: date chip grouping, payment-link parsing, short hash (pure, tested).
8. src/types/index.ts: optional reactions on Message.
9. src/store/appStore.ts: reactToMessage with immediate local update, import reactions on messages sync.
10. src/hooks/usePersistentChat.ts: send reactions to the server, roll back on failure.
11. lib/turso.ts: message_reactions table, setReaction, reactions in listMessages.
12. app/api/messages/react/route.ts: new route.
13. app/globals.css: .chat-ui variables for light and dark, bubble/chip/card styles.
14. app/layout.tsx: add Inter to the font link.
15. src/App.tsx: listen for an open-pay event so request cards open the Pay screen prefilled.
16. tests/unit/chatFormat.test.ts and additions to tests/unit/chatPrivacy.test.ts.

### Build Sequence
1. Add .chat-ui variables, Inter and chatFormat.ts with tests.
2. Build PaymentCard, MessageBubble and date chips; switch ChatPanel to the new header, messages and input bar, keeping every existing action working.
3. Move InChatPayModal; wire Send, "+" and quick-action chips.
4. Reactions backend (table, route, listMessages) with tests; then store and sync; then the long-press bar and chips.
5. Request and Split windows, request cards, open-pay handoff.
6. Check dark mode and 360px layout with keyboard open, bottom tabs hidden, safe-area spacing.
7. Typecheck, lint, unit tests, production build; push; promote or redeploy newest main in Vercel.

### Done When
- [ ] Layout matches the description in light and dark mode: header, date chips, times on every message, purple sent bubbles, white received bubbles, quick-action chips, "+" input bar, round send button.
- [ ] Header shows "Arc network" with no "online" claim; badge only for wallets with a SocialPay profile.
- [ ] Payments use the new card with a receipt-based fee and a working explorer link.
- [ ] Long-press opens the reaction bar; reactions appear as chips with counts for both people and survive a reload; non-members cannot react; unknown emoji are refused.
- [ ] Request and Split create ordinary chat messages that render as cards; Pay opens the Pay screen prefilled.
- [ ] Sending, replying, delete for me, in-chat pay, sign-in, sync and notifications still work.
- [ ] Chat keeps exact screen height with the keyboard open on a phone; no sideways scroll at 360px.
- [ ] Typecheck, lint, unit tests and production build pass.

## Ready to build?
