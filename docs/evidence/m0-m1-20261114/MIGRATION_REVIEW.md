# 0003 guard review — source only

**Disposition: keep both 0003 guards unchanged. This is genuine source drift against an intentionally narrow release contract, not just a stale expected count.**

The configured `services/jill-order-desk/app-home/wrangler.canary.jsonc` has `migrations_dir: ../migrations`. Both `scripts/test-work-hq-inbox-0003-readiness.mjs` and `scripts/release-work-hq-inbox-0003.mjs` require precisely 0001–0003. The release command builder uses directory-wide `d1 migrations apply`; it does not select one filename. Comments/filenames saying SOURCE ONLY are not discovery exclusions. Current 0004/0005 are executable SQL in that directory. Their presence does not prove they are pending remotely; no fresh remote ledger was read.

| File | Content / source-only contract | Provenance |
|---|---|---|
| migrations/0001_staff_authority.sql | Existing WORK merchant authority | unchanged |
| migrations/0002_shopify_sessions.sql | Existing session storage | unchanged |
| migrations/0003_work_verified_inbox_index.sql | Single empty inbox index seed; no fast-flag activation | unchanged |
| migrations/0004_work_contact_tickets_source_only.sql | 3 tables: tickets, status events, merchant messages; 3 indexes; 3 status triggers. WORK-only, privately claimed account/Owner boundaries, distinct activation required | Introduced 0778bc9b9d961da72ce227a35da07b518766a5fb; latest file change fb2ec3d638d04335e6d630a20c211a71a38c7264 |
| migrations/0005_work_contact_customer_replies_source_only.sql | Claimed-account customer replies; unique operations, exact owner/cap guard, immutable records; separately approved schema/rollout required | 0a0e5d04de01ffc3b32696a68bb9db05f4509406 |

Canonical established isolation examples: `migration-plans/0004_work_private_media_registry.sql` is explicitly inert; archive-proposals/, quote-proposals/, intake-ledger-proposals/ keep gated SQL outside active migrations. `docs/DECISIONS.md` also requires additive agreement schema outside active migrations until runtime review. Contact documents and SQL headers keep Contact gated/OFF. This review does not infer that all historical Contact schema is unapplied.

Fresh results:

- 0003 readiness: FAIL additional 0004/0005 files.
- 0003 release offline tests: FAIL `work_0003_migration_source_drift`.
- 0003 recovery offline tests: PASS (not actual backup/restore proof).
- Additional Contact SQLite test: BLOCKED missing `shared/customer-contact-thread.mjs` imported by `shared/customer-contact-conversation-v2.mjs`. Record as separate pre-existing source-closure gap; no substitute or speculative fix added.

Proposed separate resolution, NOT implemented: first bind current remote WORK migration history to exact database identity with approved read-only evidence. Then define a canonical source-only Contact proposal owner outside the active runner directory, preserving SQL bytes and historical migration names/checksums. Update all offline readers/contracts as one scoped move if provider history permits it, or build a reviewed immutable per-release staging directory if applied history requires retaining active paths. Keep 0003's strict allowlist and rejection tests. Never broaden the allowlist to 0004/0005 or delete them to make green. Any future apply requires its own exact pending-set/preflight/approval; this report authorizes none.

No SQL, migration guard, runner, D1 state, migration history, flags or deployment was changed.
