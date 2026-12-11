## Implementation Plan: Contract payments on the Analytics page

### Summary
The Analytics "Contract payments" card shows only part of the contract's history, because the contract is read slowly through the Arc nodes. The live page reports 13 payments from 4 payers with "contract history is still being read". This plan reads the full history from the Arc Explorer in a few requests, shows volume next to the payer count, and removes the partial-data note once the history is complete.

### Architecture
- Cause: the sync scans 8,000 blocks at a time from deployment, about 10 million blocks ago; each page visit advances only a few seconds of it.
- Fix: Arc Explorer module=logs&action=getLogs returns the contract's logs with block numbers and timestamps, 1,000 per page over any block range (verified with the contract). The server reads logs from the last synced block to the latest, decodes them with the existing ArcSocialPay decoder (Payment and Tip), stores them in analytics_payments deduplicated by tx hash and log index, and marks the history complete once it reaches the latest block. Later refreshes read only new logs.
- Fallback: if the explorer is unreachable, the existing node scan runs and the page keeps saying partial. Nothing invented.
- Card: Contract payments keeps the count; second line becomes "N payers · $X volume" from stored events. Range filter still applies; tips stay included.
- The partial note shows only while history is incomplete.
- Nothing else changes.

### Files to Create/Modify
1. lib/analytics.ts: explorer-based sync ahead of the node scan, paging, optional BLOCKSCOUT_API_KEY, fallback.
2. src/components/AnalyticsView.tsx: Contract payments card second line shows payers and volume.
3. tests/unit/analytics.test.ts: explorer paging, Payment and Tip decoding, no double counting across sources, complete flag, fallback.

### Build Sequence
1. Explorer reader and decoding with mocked-explorer tests.
2. Wire into sync order, set completion flag, keep node scan as fallback.
3. Update the card text.
4. Typecheck, lint, tests; check /api/analytics against the real explorer and compare the count with the explorer's own list.
5. Push, promote or redeploy newest main in Vercel; first visit fills the history.

### Done When
- [ ] /api/analytics reports historyComplete true; count and unique payers match the explorer logs.
- [ ] Card shows count, then "N payers · $X volume", for the selected range.
- [ ] Partial note disappears when complete, returns only if both explorer and nodes fail.
- [ ] No payment counted twice; re-running the sync changes nothing.
- [ ] Typecheck, lint and unit tests pass.

## Ready to build?
