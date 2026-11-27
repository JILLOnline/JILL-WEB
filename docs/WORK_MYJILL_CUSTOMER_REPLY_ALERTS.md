# My JILL customer reply alerts · source review

## Source and release boundary

The candidate starts at `ec64b798db130998300de7e736cb2af9aa7d2420` on `jill/work-connected-local-safety`. It includes the signed thread selection from `53c92371522bbad5ef1d5452d68f48cbe898d4ab` and the later account-recovery and per-conversation reply fixes. The Accounts lane `jill/rewards-work` was at `f8bfc72b64092a183bc88ce097947154c7bb0ad4` during review. Its extension tree predates these changes. PR #214 adds HQ staff notifications. The `ACCOUNT` branch syncs the WORK storefront theme.

The October 19 Shopify receipt identifies a historical WORK app version bundling all three extensions. The current installed My JILL build and its correspondence to this candidate remain unverified. The HQ Worker canary label `567a9e4` identifies a different artifact. The offline readiness inspector found no linked WORK app config here. Review the narrow component diffs against the installed build before transferring any change, particularly the shared Google source containing later staff-notification work. [Historical app receipt](evidence/work-app-scope-release-2026-10-19.json) · [Accounts release gate](WORK_MYJILL_PREVIEW_RELEASE_GATE_20261025.md) · [Component policy](https://github.com/JILLOnline/JILL-WEB/blob/7e52c97381b3e217fa3e3efd77b086938e95bd6d/docs/architecture/COMPONENT_OWNERSHIP.md) · [Release policy](https://github.com/JILLOnline/JILL-WEB/blob/7e52c97381b3e217fa3e3efd77b086938e95bd6d/docs/architecture/RELEASE_POLICY.md).

## What runs

My JILL Home uses its existing signed Custom Order read. It shows the latest confirmed JILL reply in each owned conversation, including one followed by a customer response. A legacy `merchant_message` may also represent an ordinary status note. The new optional `public_reply` field requires a committed, same-status HQ message operation and staff actor with public text and no internal note or evidence. Older responses lacking that field continue to render their previous history. A link contains an opaque selection hint. Opening it rechecks ownership on the destination. Unknown targets show an unavailable state. Home makes no read/unread or delivery claim.

Contact Home and Contact Requests share the existing disabled account/thread gates. The optional signed list query obtains the latest sequence directly from the public merchant-message table for each claimed ticket. Home fetches no thread bodies. Selection checks a fresh owned list and opens just that ticket through the existing thread reader. An account connection without the optional sequence continues to use the original list contract.

## External heads-up rehearsal

`backend/work-customer-reply-heads-up.mjs` has no runtime importer, network client, queue writer or provider adapter. Its inputs model private server reads of a committed operation, its owned public thread, authoritative recipient and current service preferences. Fixture addresses and page configuration are isolated to tests. A proposed message contains generic copy and a sign-in conversation URL derived from a pinned, verified HTTPS account page. No captured reply text, title, customer identity or staff metadata enters its subject or body. Only canonical UUID-based thread IDs are eligible for external links.

An eligible verified preference wins. Otherwise the planner tries verified eligible email, then verified SMS with explicit reply-alert opt-in. Account suppression, explicit in-app preference, per-channel suppression, unavailable consent/contact or an unverified destination can leave only the in-app alert. A reserved, suppressed or uncertain operation consumes the same key across retries and channel changes. Provider acceptance and authenticated, correlated delivery are separate outcomes.

**Integration hold.** The merchant `message` command persists its event first and calls `jillWorkHqQueueEmail_` for the same operation. That producer takes a script lock, checks the committed event/revision and original submission email, and reserves `CustomOrderMailOutbox.operation_id`. Its historical schema stores the public note as body, is email-only and has no authoritative reply-alert preference, SMS consent, or provider receipt. The rehearsal consumes existing operation IDs regardless of channel and produces zero additional proposals for those rows. The legacy source and queue remain in place. Connecting a second producer after it would either duplicate the notification or suppress every newly queued Custom Order reply. Never forward those historical bodies with this template. [Legacy producer and queue contract](WORK_HQ_VERIFIED_REQUEST_MANAGEMENT.md) · [PR #73](https://github.com/JILLOnline/JILL-WEB/pull/73).

Before real external reservations, integrate the new policy **inside the existing guarded reservation** across both authoritative reply sources. Require a verified, owner-bound recipient/consent reader, suppression and opt-out checks at reservation and dispatch, a certified WORK account link, durable operation-key uniqueness, atomic channel selection, and a policy for held/legacy rows without replay. The dispatcher needs channel-specific provider idempotency, exact receipt correlation and authenticated receipt verification. A provider timeout must keep the reservation pending for reconciliation. Production persistence, concurrent provider attempts, sign-in redirects and delivery have only local fixture evidence or remain unverified. No operational dispatcher, new ledger or migration is introduced.

## Verification and WORK gates

The Dashboard fixture mounts the actual Shopify entry module using Preact, synthetic signed accounts and fixture-only transport. It covers Home and direct-link entry, A/B/guest isolation, stale/foreign hints, the Finished filter, and Contact being off. The gated Contact fixture opens the exact ticket. SQLite and Apps Script fakes exercise the source projections and legacy queue, including operation replay. This is reproducible locally after installing the repository and `tools/work-account-local` lockfiles with `npm ci --ignore-scripts`.

```sh
node scripts/test-myjill-customer-reply-alerts-mounted.mjs
node scripts/test-myjill-read-recovery-mounted.mjs
node scripts/test-work-conversation.mjs
node scripts/test-work-contact-sqlite-customer-readback.mjs
node scripts/test-work-customer-reply-heads-up.mjs
node scripts/test-work-hq-mail-outbox.mjs
node scripts/test-myjill-work-canary-module-graph.mjs
node scripts/inspect-myjill-work-preview-readiness.mjs
```

1. The Owner verifies the active WORK Shopify app version, the three extension UIDs, app/store, network permission and rollback versions. Reconcile the deployed Google/Worker source with the optional order marker and Contact schema. Apply only reviewed component deltas to the correct lanes.
2. With separate preview approval and a verified linked WORK app, use `npm run myjill:work:preview:signed`. Test A, B and guest, sign-out/switch, the sign-in round trip from a copied conversation link, filter reset and browser back on phone, tablet and desktop. Verify existing Messaging, Rewards and Coupons. Use synthetic customer records. Contact requires separate approval for the claimed-ticket list, public message read and underlying WORK schema before enabling its read gates.
3. Before a WORK publication, resolve or explicitly disposition historical certification failures, record tested artifact checksums and reversible pins, and obtain target-specific Owner approval. External policy/queue/receipt commissioning is a separate gate. This branch requires no Shopify publication, theme synchronization, backend activation, Google preflight, message send, or LIVE/KEEP change.

## 2026-11-27 source-only conversation layout reconciliation

Branch `jill/myjill-customer-notifications-review` reconstructs the layout
on notification source `4a823e18622e87c575bb9f8d8ac9015524ca428d`. The
reported reconciliation SHA `33356440d37ca7447d55df51545a3596d78c3115` and
original canary could not be recovered. The installed `jill-hq-work-9`
(version ID `1201397760001`) remains pending authenticated verification.
There is no byte-for-byte claim against its November 9 source.

Tracking history displays status updates. A legacy merchant event that
also changes status retains its tracking milestone without repeating its
message text. Expanded Tracking and Messages share
`ConversationMessages.jsx`, which uses the existing verified public
projection. Each composer follows the conversation. Home alerts and
navigation to the exact owned request still use the signed readers.
The signed canary manifest includes the shared renderer.

Mounted tests passed for status/history separation, chronological messages
before the composer, exact owned navigation, A/B/guest fencing and account
read recovery. The signed canary module graph and entrypoint guards passed,
as did offline bundles for Dashboard, Coupons and Account Home, the Rewards
v13 guard and redemption/packaging regressions, and the offline notification
planner. The tracked push workflows have no push filter for this branch.

The approved signed preview still requires interactive Shopify login and
a local link to the existing WORK app. Confirm the app and installed
release on `jill-work.myshopify.com` before running the signed preview.
Real browser and sign-in round trips, marked-account isolation, and the
presence of a deployed verified reply marker remain pending. Contact and
external dispatch remain gated.
