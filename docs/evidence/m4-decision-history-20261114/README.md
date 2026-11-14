# M4 canonical decision history and HQ reconciliation

**SOURCE READY — this package only.** Source commit `8dcd0e96432fddd6f13a5fa82a2773ccf2388e72`, isolated branch `jill/m4-decision-history-20261114`, based on preserved checkpoint `9478244e44ecad8c24db9c7d97167b86d706af08`. Full M4 remains IN PROGRESS. See `changed-files.json` for the exact source/checkpoint files and `tests.json` for command outputs.

## Authority and contract

D1's existing immutable agreement decision receipt remains decision authority. `reconcileWorkQuoteDecisionHistory` reads and verifies that receipt with the frozen publication and canonical owner/intake fingerprint; it creates no decision/projection table or persisted confirmation flag. The existing verified online Owner/D1 and signed Google ownership boundary supplies private authorization through `reconcileAuthorizedWorkQuoteDecisionHistory`.

The source-only `jillWorkQuoteDecisionHistory_` operation reuses the existing CustomOrderEvents ledger, lock, read-only sheet/header checks, immutable intake owner/hash and actual canonical append helper. It has no doPost registration. Its new capability property is absent/default OFF. The combined canonical Custom Order/Rewards Apps Script file is byte-for-byte unchanged. No public route, manifest, secret or installed configuration changes.

A domain-separated HMAC binds exact request, agreement revision/hash, verified customer, original source revision/hash, operation ID, decision, expected event revision, timestamp, mode and challenge. Response signatures bind all correlation fields plus event revision and proof time. Strict bounded validation excludes diagnostics/arbitrary metadata. The transport has no default fetch or provider endpoint and was used only as a local signed simulator in this cycle.

Under the existing script lock, the projection rechecks canonical owner/hash and intake timestamp, validates contiguous history, deduplicates the global operation ID, rejects different-operation decisions for the same agreement revision and rejects stale append ordering. The event retains current customer/internal statuses. A fixed public note identifies the quote revision and decision; typed agreement correlation is private event metadata. It uses existing customer-response author/kind semantics. No booking/calendar event, staff note, price/cost metadata, email or financial action is generated.

## Confirmation and HQ

A projection is confirmed only after exact signed operation ACK **and** separate fresh nonce-bound signed operation readback agree on the event revision. Missing/malformed ACK or failed readback stays unconfirmed. Read-only ACK and receipt queries recover an existing operation after timeout/remount without appending. Concurrent and repeated explicit projection requests return the same event. There is no second projection state machine/cache to become authoritative.

After callbacks finish, reconciliation rereads the immutable quote head; a newer quote makes the old result stale. The existing Quote Studio preflight read model now carries a fixed-field decision-history result: pending, confirmed, stale, conflicting, unavailable (plus OFF/no-decision). All downstream capabilities remain false, including booking. A D1 receipt, a transport 200 or an unauthenticated response is not success.

Canonical history projection advances the request revision. Customer readback now preserves an already-decided immutable snapshot when its exact receipt, owner and original hash match across later revisions. Earlier source revisions remain denied for unaccepted decided snapshots, and unanswered quotes retain their original stale-source hold. Private metadata never enters the existing public thread projection.

## Validation

All affected commands passed:

- `node scripts/test-work-quote-decision-history.mjs`
- `node scripts/test-work-quote-source-boundary.mjs`
- `node scripts/test-work-quote-publication.mjs`
- `node scripts/test-work-hq-quote-messaging-hold.mjs`
- `node scripts/test-work-conversation.mjs`

The new test executes the actual source-only GS handler plus existing canonical event append/read/owner-hash/header/public-thread helpers in a VM with in-memory sheets, and unchanged proposed agreement SQL in SQLite `:memory:`. Coverage includes lost ACK after commit, failed/mismatched readback, duplicate/concurrent/remounted retries, separate read-only confirmation, correct public author/field exclusion, wrong customer/source proof, changed fingerprint, global operation collision, metadata conflict, event-order races, newer quote head during readback, verified Owner denial, OFF states, all five HQ outcomes, and unchanged pending-only commerce intent. A focused extension verifies decided customer snapshot recovery and rejection of earlier canonical source revisions. The new test ran initially, after the related decided-readback change, and after that focused negative-case extension; each adjacent affected command ran once. No broad suite/build or provider operation was repeated.

`git diff --check` passed. Existing passing local workerd/D1, Customer Account auth, eight-route/Contact and HQ typecheck/build evidence is reused where unchanged. No migration/proposal SQL, existing Rewards/Custom Order monolith, UI, deployment or router file changed. All transport/history writes were simulated locally; no actual external event-history write occurred.

## Remaining dependencies and release status

No remaining source dependency identified for this isolated decision-history/HQ reconciliation package. Actual source-only operation registration/configuration, reviewed migration packaging and authenticated WORK acceptance remain separately gated; this is not deployed acceptance.

Next M4-to-M5: bind verified acceptance history to the exact immutable Shopify draft intent and existing one-create/readback/recovery guard, retaining OFF execution and separate invoice authorization. This package never calls `advanceWorkCommerce` or changes an outbox to event-confirmed. Request Changes / Decline confer no commerce authority. There is no Events & Decor booking/calendar linkage.

M0/runtime, authenticated WORK acceptance and 0003 remain HOLD. Contact OFF, ninth route inactive, existing eight-route My JILL unchanged, Rewards v13 untouched and Levels deferred. No merge, push, deployment, migration execution, publishing, customer communication, invoice, payment, booking confirmation or LIVE/KEEP action.
