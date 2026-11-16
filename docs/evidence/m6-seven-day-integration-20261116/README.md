# Seven-day guest claim / integrated local M6 checkpoint

Exact starting source: 04f55c30, preserved unchanged. The branch applies the approved event-specific seven-day policy without changing Contact/shared claim primitives, payment policy, D1 schema, active migrations or runtime flags.

Original intake creation under the source lock records its own issued_at_ms and exact +604800000 expiry. No client or retry clock controls that date. New claims at/after cutoff are denied under the lock; prior accepted exact-operation receipts remain recoverable without a new claim/renewal. Legacy source records retain their stored deadline and cannot exceed the approved bound. Source rows are neither extended nor deleted on expiry.

## One integrated local pass — PASS

integrated.json records `node scripts/test-work-m6-integrated.mjs`, exit 0, on a fixed synthetic clock independent of execution date. It runs the affected actual GS intake/auth/partial-write/ownership checks and expired-proxy check, then a connected M6 journey:

1. Actual signed guest intake records source issuance/deadline. A later submission replay preserves the original raw bytes/deadline.
2. A new claim 1 ms before expiry succeeds; a different unclaimed inquiry at exact expiry denies without owner/event writes. Another account cannot reuse a spent proof. Exact completed-operation recovery does not renew the deadline.
3. Both original inquiries remain stored. Authorized HQ gets the expired, unowned inquiry; the customer cannot infer ownership from contact data. Original ID/hash survive.
4. The actual verifier-minted claimed source proof feeds immutable agreement publication/acceptance, reviewed HQ resources/plan, existing explicit customer signature producer and signed authority readback. No synthetic substitute proof is used for that handoff.
5. Existing native Order SDK adapter reads mocked verified amounts/linkage. No mutation query can execute. Inquiry, accepted terms, reviewed plan, signature and payment alone leave calendar empty.
6. A receipt write fault after booking staging rolls back reservations and keeps calendar empty. A successful explicit private-kernel reservation commits one booking/receipt; retry returns the same booking and calendar remains exactly one. Canonical public booking dispatch still returns permission_denied.

The source Sheets/lock and D1-shaped SQLite clients are local fixtures. No provider reads/writes, actual bookings or WORK acceptance are claimed. GS fixture extraction reuses the original test helpers; existing booking fixture accepts the real minted proof without changing default fixture behavior. Integrated pass succeeded first run; no repeated suite.

## Reused evidence / checks

- domain-guard.txt: existing Custom Order contract guard PASS; git diff --check PASS.
- Prior payment/receipt/plan/resource/D1 evidence is reused from ../m6-booking-payment-20261115/, ../m6-agreement-evidence-20261115/, ../m6-resource-plan-20261115/, ../m6-hq-resources-20261115/ and ../m6-booking-d1-20261115/. Their unrelated paths, native provider simulations and schema checks are unchanged and were not rerun. No HQ build, screenshots or broad audit.
- Exact source delta and checkpoint pin are recorded alongside this index. All evidence is retained inside the repository, outside /tmp.

## Holds / next boundary

Guest expiry policy is source-closed. M6 is locally SOURCE INTEGRATED through this checkpoint; reschedule/cancel/release audit and separate event service pricing remain lifecycle dependencies. Runtime/schema/customer/provider commissioning and authenticated WORK acceptance are still HOLD; 0003 unchanged/HOLD. Booking/provider/autopay/financial execution and Contact OFF. Calendar is confirmed-only. Rewards v13 untouched; Levels deferred. No merge, push, deployment, migration, customer communication or LIVE/KEEP operation.
