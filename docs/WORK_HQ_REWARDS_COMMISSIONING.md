# WORK Rewards commissioning

Targets are WORK shop `jill-work.myshopify.com`, Worker
`jill-order-desk-canary-work`, and D1 `3f17c186-c794-4e00-8f20-017191373a19`.
The directory source is `2b9a2c108b978c499b3b89ff528eaa41b76650f2`.
Commissioning requires an integrated HQ artifact and a pinned WORK Apps
Script deployment. Keep both HQ execution gates and wallet writes off
while preparing those artifacts.

## Database

Stage only `services/jill-order-desk/reward-proposals/0017_work_reward_adjustment_journal.sql`.
Its SHA-256 is `e71c4ab6fda04bce7e2b8ff83626736462e644a883a8c3dd17db33a817b5afe4`.
Use an isolated Wrangler release config whose migrations directory contains
only that file and whose D1 binding, database ID and migration ledger match
WORK. Confirm 0010–0016 are recorded, 0017 is absent, and neither
`jill_work_reward_adjustments` nor `jill_work_reward_adjustment_applications`
exists. Capture a pre-migration D1 bookmark. List pending migrations before
running the approved apply.

```sh
wrangler d1 migrations list jill-order-desk-work --remote --config "$REWARDS_RELEASE_CONFIG"
wrangler d1 migrations apply jill-order-desk-work --remote --config "$REWARDS_RELEASE_CONFIG"
wrangler d1 migrations list jill-order-desk-work --remote --config "$REWARDS_RELEASE_CONFIG"
```

Read back both tables, uniqueness and foreign-key constraints, and the
immutability triggers. Preserve the journal and application receipts during
runtime rollback.

## Wallet and gate sequence

1. Pin a WORK-only Apps Script deployment with signed adjustment support.
   Confirm its SHOP_DOMAIN and wallet namespace resolve to the existing WORK
   v13 wallet. Record its previous deployment for rollback.
2. Provision a new high-entropy shared secret via the Worker secret binding
   and the WORK Apps Script property `JILL_WORK_REWARD_ADJUSTMENT_SECRET`.
   Use interactive/private secret input. Pin the Apps Script `/exec` URL as
   `JILL_WORK_REWARD_WALLET_ENDPOINT`.
3. Upload an inactive HQ artifact with `JILL_WORK_HQ_REWARD_JOURNAL_ENABLED`
   and `JILL_WORK_HQ_REWARD_APPLY_ENABLED` off. Read back configuration,
   compare with version 70 and obtain traffic approval.
4. Enable the journal for an approved Owner session. Verify member lookup
   and recording without a wallet balance change. Obtain execution approval
   before enabling `JILL_WORK_HQ_REWARD_APPLY_ENABLED` and the WORK Apps
   Script property `JILL_WORK_REWARD_ADJUSTMENTS_ENABLED`.
5. On a designated WORK test member, verify a grant, deduction, compensating
   reversal, duplicate operation recovery and readback from Shopify. Confirm
   that the same operation changes the balance at most once. Recheck baseline
   purchase/refund behavior and issued coupon state.

To stop writes, turn off the Apps Script adjustment property and restore
approved HQ traffic to version 70 or its current approved successor. Keep
canonical wallet metadata and D1 receipts. Use signed compensating adjustments
for an incorrect applied entry. Flexible redemption remains gated.
