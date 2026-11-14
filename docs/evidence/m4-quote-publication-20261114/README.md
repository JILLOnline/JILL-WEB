# M4 immutable quote publication/readback checkpoint

SOURCE-only branch `jill/m4-quote-publication-20261114`, descending from immutable local `b9e8b46253b738182762969c56246cc8cc03c802`. All previous evidence and dirty worktrees preserved. No provider operations or runtime writes.

## Contract and correction

Canonical path: verified saved worksheet/source → `inspectWorkQuoteCommerceHandoff` → `calculateAuthorizedWorkQuote` → `freezeWorkQuote` → `publishWorkQuote` → `readOwnedWorkQuote` → `projectOwnedWorkQuotePreview`. The first two adapters still require private canonical caller wiring; this is a source composition map, not an operational path.

The existing immutable agreement owner now requires `readAuthorizedSource({submissionId,staffId})` before any publication query/write. This server-only callback must reverify the existing Shopify online Owner/D1 grant and read the canonical signed source; it must never accept browser identity/source truth. Returned shape is the existing agreement source `{customer_gid,revision,sha256}`. Absence, denied ownership or source failure fails closed. There is no new auth mechanism, policy activation, route or flag.

For new operations, customer/source revision/hash must match the frozen snapshot, and publication must still be fresh (30 seconds) and unexpired after asynchronous authorization. An exact existing operation can return its immutable receipt after a source revision advance, without moving the head. Input is detached before awaits. Revision CAS and the accepted-agreement lock remain canonical. Concurrent same-operation retries use the existing unique operation constraint and verify the exact persisted submission/revision/hash. A cross-request collision cannot advance the losing head. No schema changes or extra agreement storage.

Customer reads retain independent signed ownership verification before SQL, latest-head selection and the explicit public projection. Drafts/unpublished snapshots have no public row; changed-source quotes have no terms; expired quotes remain read-only with all action capabilities false. Publication never invokes acceptance, commerce intent, Shopify resources, invoice, payment or booking.

## Validation

`tests.json` contains exact command outputs and exit codes. Focused publication integration passed against the unchanged proposed agreement SQL in `node:sqlite :memory:` only. Coverage includes denied/missing source authority, explicit revision/hash mismatch, async freshness, concurrent exact retries, cross-request operation collisions, caller mutation during awaits, old receipts after newer heads, atomic rollback, customer A/B and foreign-shop denial, private-field exclusion, unpublished/expired readbacks, and empty acceptance/commerce tables.

The initial focused run passed. One additional late-authorization clock case was then added and the focused test rerun successfully. Each adjacent check ran once: calculation, commerce handoff, quote/messaging holds, merchant authorization, canonical custom-order ownership, account architecture. All passed. `git diff --check` passed. Existing local workerd agreement fixture was updated for the required callback; workerd was not executed in this cycle. In-memory SQLite proves SQL behavior locally, not provider D1/runtime acceptance.

## Remaining source dependency and milestone status

**M4 SOURCE PARTIAL; not a complete authenticated publication/readback handoff.** The signed merchant detail reader deliberately strips ownership tokens and immutable intake metadata. The existing draft `source_sha256` fingerprints revision/item identities only; it is not the immutable owned intake hash required by agreement authority. There is no concrete `readAuthorizedSource`/`readOwnedSource` agreement consumer. Do not infer customer ownership from email, expose raw intake, reuse that draft hash, or invent a replacement source owner. A source recheck across Google and D1 is not a cross-system transaction; owned readback hides a source that advances after publication, but a canonical publication/event confirmation still needs its existing signed source boundary wired. Delayed UI-response invalidation belongs to the future authenticated consumer; it is not certified by this repository test.

Next M4 task: add the private server-side canonical owner/fingerprint adapter using the existing signed ownership ledger and online Owner/Customer Account verification, remaining OFF. Then complete isolated publication/readback composition coverage before customer decision handling. Request Changes / Decline durable event contracts still need connection; do not automatically invoke the existing acceptance commerce outbox or any downstream action.

M0 IN PROGRESS; WORK acceptance HOLD. 0003 migration packaging remains a separate known HOLD, unchanged and not rerun. Contact remains SOURCE READY in its isolated OFF package; ninth route inactive. Rewards v13 untouched; Levels deferred. No merge, push, deploy, migration, publication, activation or LIVE/KEEP operation.
