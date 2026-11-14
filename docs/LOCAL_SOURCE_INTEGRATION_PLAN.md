# Future local source integration plan

Master feature authority: #152. Dashboard: #203. M0 IN PROGRESS; installed WORK and migration-boundary verification HOLD. This plan authorizes no merge, push, migration, publication or activation.

## Owner priority decision — November 14, 2026

Prioritize HQ, My JILL, Requests, Messaging, Contact, Quote Studio, Shopify commerce, Events and connected operational journeys. Safe source engineering continues while runtime acceptance is blocked.

**Deferred backlog: Rewards Levels upgrade (#198), tracked by master #152 and dashboard #203.** Revisit only after core journeys and integration dependencies are ready. The Owner and ChatGPT define levels, progression, benefits and customer presentation; engineering implements subsequently approved requirements. This is not authorization to implement tiers or redesign Rewards.

Preserve existing v13, balances, coupons, customer experience and canonical wallet authority. No Rewards migration, balance/schema change, new redemption rule or premature tier work. Earlier flexible-policy planning is deferred too. All release gates remain intact.

The accepted local changes form one existing descendant chain; there is no need to merge those branches into each other or reapply duplicate patches:

| Order | Local source/evidence pin | Contribution |
|---|---|---|
| Reference | d98ecef49696a249757fca8fcba37b3c59df6e0b | Reconciled #205/#206/#207/#209/#210; selected #209 retained, #208 excluded; #204 remains separate planning |
| 1 | f18c5ce3b42ed1315713bbb1b3fba888a026f9f7 | Deterministic Home fixture clock and UTC boundary regression |
| Evidence | c3c01ff0ec80d99a8348f58b0df173807032d4bd | Durable reconstructed M0 checkpoint and mounted Requests evidence |
| 2 | 36803270093463b2540867311bda15c9066f4a51 | Requests Stage/action layout correction + geometry regression |
| Evidence | 983c3fda3622d521011f9ced277192a4a1c43043 | Preserved before/after layout evidence |
| 3 | 280965d3934e13fe8d231e7866521e10af563406 | Chevron hit-target correction + focused regression |
| 4 | 0ea077f6855a36c98ef2afadd3e6362b9c21daa0 | Restored canonical Contact ticket/thread dependency chain; exact historical bytes, default OFF |
| 5 | c04fab1c49f6deb09d29281e8e16c1d539ca05a7 | Restored canonical private-code claim adapter and in-memory exact-ACK/readback draft ledger; no screen/route activation |
| 6 | d819fed6cdf61ad807f2d26afaffcd305f6b7108 | Three historical screens packaged behind an isolated default-OFF composition; no ninth route |
| 7 | 8c4ed110e3e4d646a565ce237ba47d5b2fab348e | Verified Shopify principal lifecycle bound to Contact; isolated package SOURCE READY, all runtime gates OFF |
| 8 | b9e8b46253b738182762969c56246cc8cc03c802 | Public quote totals allowlist; private costing metadata excluded, all commerce actions remain OFF |
| 9 | 13566690b65e10ee13652ba2aec12ee0c972e81c | Mandatory authorized canonical-source publication recheck, concurrent operation receipt safety, immutable async payload and owned public-readback coverage |
| 10 | ca1a90c2c6fe05e337326aeb9b82c40236e428f4 | Private signed canonical ownership/fingerprint composition; publication/readback package SOURCE READY; authenticated revision-bound customer decisions recorded behind OFF gates |
| Evidence | 9478244e44ecad8c24db9c7d97167b86d706af08 | Private source-binding readiness checkpoint |
| 11 | 8dcd0e96432fddd6f13a5fa82a2773ccf2388e72 | Canonical signed decision-history projection and HQ reconciliation SOURCE READY; financial and booking execution disconnected |

Future integration should review the exact current source commit and changed-file list, preserving the above patches once. Existing dirty handoff Requests and candidate staging-helper edits remain outside this chain. Do not fold them in by branch name or overwrite them. Prior evidence is reusable; rerun only checks affected by a later change.

Contact isolated source package: **SOURCE READY**. The recovered imports/screens, claim/read/reply/draft contracts and verified-account lifecycle now have focused executable coverage. No remaining missing source dependency is identified for this isolated package. Ninth-route registration and real signed WORK acceptance remain intentionally unperformed; SOURCE READY is not authorization to activate.

Move engineering focus to M4 Quote Studio. The customer quote preview totals privacy gap is corrected with a strict five-field public projection and a focused regression. The private quote publication/readback package is now **SOURCE READY** (only this isolated M4 package; not all M4). `work-quote-source-boundary.mjs` composes the existing verified online Owner/D1 policy and Customer Account JWT boundary with `readWorkGoogleQaOwnerBinding`, then maps only its challenge/HMAC-verified canonical owner/revision/original-intake hash into the existing immutable agreement owner. Publication and account operations remain default OFF with no routes registered. No draft fingerprint, email, arbitrary metadata or browser customer ID becomes source authority. Exact immutable readback is covered through the strict public preview allowlist.

Advanced the next M4 dependency: authenticated Accept / Request Changes / Decline now produce one revision-bound exact-operation decision receipt in the same agreement authority. Accept retains the existing acceptance plus pending-event outbox transaction; the other decisions create no commerce intent. Public readback includes an allowlisted current-revision decision receipt. This adds only an inert decision table proposal inside existing `quote-proposals/0009_work_quote_agreements.sql`; no migration path, database or runtime changed. Exact-operation replay succeeds; a different operation ID cannot alias the receipt, conflicting decisions are rejected, and a new quote revision can receive its own decision. Existing accepted terms remain locked. Focused boundary/proof/JWT/public-projection tests and real local workerd/D1 transaction regressions pass. Evidence: `evidence/m4-quote-source-binding-20261114/README.md`.

Decision-history / HQ reconciliation package: **SOURCE READY**, source commit `8dcd0e96432fddd6f13a5fa82a2773ccf2388e72`. The existing immutable decision authority projects Accept / Request Changes / Decline into the existing CustomOrderEvents ledger under its lock, with original owner/intake fingerprint verification, one global operation ID and contiguous request-event ordering. No new decision table/database or projection-status store. Fixed customer-response notes retain existing public author/kind semantics and unchanged request/internal statuses; typed agreement correlation remains private. Confirmation requires exact signed operation ACK plus a separately challenged authenticated readback of the same event revision. Fresh read-only ACK/readback queries recover remounts without appending. Timeouts, missing proof, conflicts and unavailable reads do not imply success. A final quote-head read prevents delayed results becoming current-quote confirmation. The existing HQ Quote Studio preflight read model carries an allowlisted pending/confirmed/stale/conflicting/unavailable decision-history result. Decided immutable quotes remain readable across later canonical history revisions with the same owner/hash; unanswered quotes keep the existing stale-source restriction. An earlier source revision cannot authorize an unaccepted decided snapshot.

Five focused affected checks passed, including actual canonical Apps Script helpers executed locally, signed ACK/readback loss and duplicate retry/concurrency cases. Additional focused assertions cover decided readback after projection and rollback/stale source denial. Existing passing workerd/D1 and HQ typecheck/build evidence is reused; no SQL/manifest/route/UI changed in this package. Evidence and exact changed files: `evidence/m4-decision-history-20261114/README.md`.

**Remaining dependency within this source package:** none identified. Full M4 is still IN PROGRESS. The source-only Google operation is unregistered and its WORK feature gate remains absent/OFF; actual endpoint/permission/schema packaging and authenticated WORK acceptance remain separate HOLD/release gates. No runtime acceptance is implied.

**Next M4-to-M5 functional task:** bind confirmed acceptance history to the exact immutable Shopify draft intent through the existing one-create/readback/recovery guards, retaining default-OFF execution and a separate explicit invoice authorization. Request Changes / Decline never authorize commerce. Do not call a commerce executor from history reconciliation, create invoices/payments, or create/confirm Events & Decor bookings/calendar entries. Preserve Rewards v13 and defer Levels. Do not keep auditing Contact after its source exit.

Separate gates remain: canonical migration packaging for 0003 versus source-only 0004/0005, fresh installed WORK identities/permissions/rollback, actual signed Owner/Customer A/B/guest acceptance and explicit approval for each provider/release action. No migration guard weakening or financial/Rewards policy changes. An importable source transport is not runtime acceptance.
