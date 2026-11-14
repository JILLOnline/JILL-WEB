# M4 private quote publication/readback source package

**SOURCE READY — this isolated package only.** Source commit `ca1a90c2c6fe05e337326aeb9b82c40236e428f4`, branch `jill/m4-quote-source-binding-20261114`, descendant of preserved `13566690b65e10ee13652ba2aec12ee0c972e81c`. Original dirty checkout, immutable integrated candidate and prior evidence were preserved. Exact source/checkpoint files are in `changed-files.json`; command outputs and failed attempts are in `tests.json` (machine paths sanitized).

## Completed contract

`work-quote-source-boundary.mjs` is the private, default-OFF composition owner. It reuses the existing official SDK online Owner → WORK D1 `requests.write` policy, binds the immutable snapshot's staff ID to that Owner, and rechecks access after outstanding proof reads. This is the same Owner capability used for saved quote draft commands, not a new grant or activated publication route. Fresh native-calculation snapshots still come from the existing trusted calculation/freezing owners; browser prices or snapshots must never be passed as authority.

The existing `readWorkGoogleQaOwnerBinding` performs the domain-separated HMAC request/challenge/response verification. Its existing source-only Google operation checks the exact original request, owner ledger, raw-payload fingerprint, contiguous event revision and one-time nonce. The adapter maps only signed `owner_customer_gid`, `source_revision`, and `raw_payload_sha256` to the existing agreement source contract. No new hash algorithm, ownership ledger, auth mechanism or database. Existing merchant-detail privacy boundaries stay intact. Invalid/missing proofs, changed fingerprints, stale/mismatched revisions, wrong owners, unavailable authority, revoked access and signature/challenge tampering fail closed.

`publishWorkQuote` remains the immutable snapshot/CAS/operation-receipt authority. Even an existing-operation replay rejects a changed original fingerprint; a confirmed original operation may still read its receipt after canonical event revision advances without moving the head. Source snapshots are detached before awaits; concurrent/delayed publications cannot overwrite a newer head.

`readAuthenticatedWorkQuote` derives identity solely through the existing verified Customer Account JWT boundary, verifies exact canonical request ownership before agreement SQL, then uses the existing public allowlist. Expiry is assessed after source/database awaits; token expiry also denies late reads. Draft/unpublished agreements have no public snapshot. Changed-source quotes disclose no terms; expired snapshots are read-only. No cross-account cache/state owner was introduced. No customer UI or route was activated.

## Advanced customer decisions

`recordAuthenticatedWorkQuoteDecision` implements authenticated **Accept / Request Changes / Decline** using the same private source adapter and immutable agreement owner. It validates explicit USD total, quote revision/hash and exact owner. The existing inert `quote-proposals/0009_work_quote_agreements.sql` now proposes one decision receipt per immutable revision and a unique operation ID. This is an extension of the existing agreement authority, not another lifecycle or applied migration. No migration directory or 0003 guard changed.

The exact-operation retry returns its existing receipt; conflicting decisions, amounts/hashes/revisions or operation reuse fail. An unrelated operation ID cannot alias an earlier decision receipt. A new published revision may receive its own decision while old receipts remain immutable. The customer projection allowlists current-revision decision kind/operation/revision/hash; no private proof fields pass through.

Accept atomically records the decision, existing accepted-terms link and existing `accepted_pending_event` outbox. It invokes no downstream executor. Request Changes / Decline record only their decision receipt and do not create a commerce intent or mutate request status/calendar/booking. Actual canonical Google public event projection remains the next dependency; the durable receipt is not proof of HQ/event reconciliation.

## Tests and housekeeping

All six focused commands in `tests.json` passed: new source-boundary/decision integration, existing publication concurrency, Google owner proof, exact Shopify customer bridge, Customer Account JWT negatives, and quote/messaging public projection. The new test covers OFF/no calls, merchant identity denial, staff mismatch, invalid signatures/challenges/fingerprints/revisions, authority revocation/outage, A/B access, authentication expiry during proof/database awaits, quote expiry, one immutable concurrent publication, decision amounts/currency/hash/revision, exact retries, conflicting decisions, new revisions, public receipt readback and pending-only acceptance.

The existing real **local** workerd/D1 regression passed, including atomic rollback of decision + acceptance + outbox and the preexisting immutable delivery/ownership/commerce-recovery tests. It uses `remote:false` databases and synthetic callbacks exclusively. First attempt was blocked by sandbox loopback/default log-path permissions. An approved local-only retry ran and exposed a historical test expecting a different operation ID to alias the original receipt. That expectation was replaced with an exact-operation success assertion plus a different-operation denial assertion, consistent with this task's signed operation contract. The final local run passed. No acceptance assertion or 0003 guard was weakened. Source-boundary testing initially passed, then was extended with a database-await token-expiry case and passed again; no unrelated full suite was repeated.

`git diff --check` passed. No HQ UI/types, platform API operations or manifests changed, so prior HQ typecheck/build and eight-route/Contact evidence are reused. The Shopify skill documentation search was attempted with instrumentation disabled but failed due unavailable network; no generated GraphQL/schema changes require validation. Created dependency symlink was removed; generated local harness artifacts were moved out of the source worktree. Durable evidence is here, outside `/tmp`.

## Status and next dependency

- This private publication/readback source package: **SOURCE READY**; all operations default OFF, no runtime routes.
- Customer decisions: authenticated durable source receipt path implemented; canonical signed event/HQ timeline projection still incomplete. Next implement same-operation event ACK/readback and reconciliation for all three decisions using the existing Google event owner. No automatic resource creation, invoice, payment or confirmed booking.
- All M4: **IN PROGRESS**. No WORK acceptance inferred from synthetic tests/local D1.
- M0/runtime, authenticated WORK acceptance and 0003 migration packaging: **HOLD**. Actual private owner-proof endpoint registration/configuration and any schema release remain separately gated.
- Contact OFF, ninth route inactive, existing eight-route My JILL and Rewards v13 untouched; Rewards Levels deferred. No merge, push, deploy, publishing, remote D1 write, migration execution, customer message, financial write, calendar or LIVE/KEEP action.
