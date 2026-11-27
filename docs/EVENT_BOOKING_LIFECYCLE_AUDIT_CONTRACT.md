# Event booking lifecycle and allocation-release audit

**Status: proposed design for source review; no executable lifecycle or new business-policy approval.**

This document specifies the next reschedule, cancellation and release-audit
boundary for [Events #192](https://github.com/JILLOnline/JILL-WEB/issues/192).
The inspected combined source is
[`6588f1a8ad7f3592778e697f5ffcb7e1a8cce466`](https://github.com/JILLOnline/JILL-WEB/commit/6588f1a8ad7f3592778e697f5ffcb7e1a8cce466).
The canonical engineering checkpoint identifies this contract as the next M6
source task in
[`PROJECT_STATE.md` at `85158b02`](https://github.com/JILLOnline/JILL-WEB/blob/85158b02e937f90ddb59f1dfc7b707951c1c593a/docs/PROJECT_STATE.md).
The [delivery dashboard #203](https://github.com/JILLOnline/JILL-WEB/issues/203)
owns milestone acceptance.

The requirements below are proposed acceptance criteria for later
implementation. They do not commission a route, capability, schema, provider,
customer action or booking. They do not approve cancellation fees, refunds,
forfeitures, reschedule eligibility or reopening. Existing approved payment
and guest-claim rules retain their current owners. Source implementation,
authenticated WORK acceptance and release remain distinct evidence states.

## 1. Existing facts and owners

Read this contract with [domain ownership](DOMAIN_OWNERSHIP.md), the
[event-service contract](EVENT_SERVICE_DOMAIN_CONTRACT.md),
[booking storage contract](BOOKING_STORAGE_TRANSACTION_CONTRACT.md),
[resource source decisions](BOOKING_RESOURCE_SOURCE_DECISIONS.md),
[approved payment policy](EVENT_BOOKING_PAYMENT_POLICY.md), and
[QA certification](QA_CERTIFICATION.md).

| Fact or operation | Existing owner | Lifecycle responsibility |
| --- | --- | --- |
| Event inquiry and verified source identity | [`backend/work-event-intake.mjs`](../backend/work-event-intake.mjs) and its existing signed Google WORK intake/history authority | Preserve the original inquiry, source identity and ownership; define an authoritative amendment handoff before consuming replacement dates or venue details. |
| Customer identity | Existing verified Shopify Customer Account boundary | Contact email, a browser customer ID or a claim-shaped object cannot authorize a booking change. |
| Immutable agreement, acceptance, signature and optional consent | [`work-quote-agreement.mjs`](../services/jill-order-desk/work-quote-agreement.mjs) and its existing source/evidence boundary | Supply exact current amendment terms and separately verified signature/consent receipts; retain historical agreements. |
| Booking and availability | [`work-event-booking.mjs`](../services/jill-order-desk/work-event-booking.mjs) | Own lifecycle transitions and the one capacity/travel evaluator. |
| Atomic storage and protected read set | [`work-event-booking-d1.mjs`](../services/jill-order-desk/work-event-booking-d1.mjs) | Commit the effective booking revision, operation receipt and allocation consequence atomically. |
| Exact schema, dependency generation and immutable storage | [`work-event-booking-d1-schema.mjs`](../services/jill-order-desk/work-event-booking-d1-schema.mjs) and the inert [`0011` proposal](../services/jill-order-desk/booking-proposals/0011_work_event_bookings.sql) | Protect any reviewed lifecycle additions with the same exact schema/epoch/expiry boundary; no active migration is authorized here. |
| Resources and agreement-bound plan | [`work-event-resources.mjs`](../services/jill-order-desk/work-event-resources.mjs) | Verify current crew, equipment, venue, directional travel and reviewed plan references. |
| Approved payment prerequisites | [`work-event-payment.mjs`](../services/jill-order-desk/work-event-payment.mjs) | Reuse approved terms and verified native observations; own no payment ledger or execution. |
| Merchant identity and permission | [`jill-merchant-policy.mjs`](../backend/jill-merchant-policy.mjs) and [`merchant-access.mjs`](../services/jill-order-desk/merchant-access.mjs) | Authorize the precise lifecycle action and recheck current authority. |
| Active Calendar | `readWorkEventBookingCalendar` in the existing booking owner | Project only the current effective confirmed revision with matching committed proof. |
| Request archive and conversation presentation | Existing request/archive and conversation owners | Change only their own records/projections; invoke no booking or financial transition implicitly. |

At the inspected source, `booking.read` and `booking.confirm` are disabled in
the canonical merchant policy. `booking.resources.manage` is a source-only
review capability using the existing explicit staff-grant boundary. No
reschedule or cancellation capability exists. Future capability names and
role eligibility require explicit review; `requests.write`, a resource grant
or a caller-supplied `enabled` flag does not confer lifecycle authority.

### Current implementation limit

The current schema has one immutable confirmed booking per request, an exact
confirmation receipt, and an allocation view derived from confirmed booking
JSON. UPDATE and DELETE of booking/receipt rows are prohibited by storage
triggers. The current private kernel implements confirmation, not lifecycle
revision writes. A direct overwrite of its command, a state-column patch, a
deleted receipt or a second calendar database cannot satisfy this contract.

The existing
[integrated M6 evidence at `f4ec733e`](https://github.com/JILLOnline/JILL-WEB/blob/f4ec733e0dfdab5bb37f15df7b8935a2216105e9/docs/evidence/m6-seven-day-integration-20261116/README.md)
proves a local intake/claim/agreement/signature/payment-observation/confirmation
journey. It does not prove rescheduling, cancellation, operational payment,
external Calendar integration or authenticated WORK acceptance.

## 2. Meaning of each action

| Action | Required effect after verified commit | Effects it does not carry |
| --- | --- | --- |
| Propose or preview a reschedule | Return proposed differences, current availability and unresolved prerequisites. | No reservation, release, calendar move or customer approval. |
| Commit a reschedule | Keep the booking ID; append the transition and atomically replace its effective schedule and allocations. | No second booking/calendar event, charge, refund, invoice or external message. |
| Cancel a booking | Append cancellation and release audit; atomically remove the booking from active allocations and active Calendar. | No destruction of historical proof, Shopify Order cancellation, refund, fee waiver or customer send. |
| Release allocations | Record the exact allocation consequence of a committed cancellation or replacement reschedule. | No independent toggle that leaves a confirmed event without required resources. |
| Read history or recover an operation | Return verified historical action and separately identified current revision/state. | Historical success is not evidence that the old schedule remains current. |

There is no general-purpose standalone release command in this proposed
scope. Partial release, emergency release, partial cancellation and reopening
need approved semantics before implementation. Resource downtime is an
availability fact; it does not silently cancel existing confirmed bookings.
An affected booking instead needs explicit operational review.

### Effective lifecycle

An initial confirmation establishes a durable booking identity. A reschedule
changes confirmed revision `n` to confirmed revision `n+1` under that identity.
Its historical action is `rescheduled`; it is not a second active booking.
Cancellation establishes an inactive cancelled revision and releases its
effective allocations. Completion and reopening are outside this package
unless their policies are separately specified.

Pending proposals leave the current revision intact. `commit_unconfirmed`,
`needs_reconciliation`, denied and conflicting results describe operations or
reads; they do not manufacture durable lifecycle transitions. Calendar errors
return unavailable status, not an apparently empty successful calendar.

## 3. Proposed immutable revision and current-projection model

Extend the existing booking authority with append-only lifecycle revisions
and exact operation receipts, plus one protected current-head/projection.
This is a design proposal, not an approved schema. Keep the original
confirmation and its receipt immutable. Do not backfill invented transitions
or treat an unverified legacy row as a valid lifecycle head.

The current projection must identify exactly one effective revision for each
booking. Its identity, previous revision, normalized input, transition receipt
and original confirmation chain must agree. Missing links, duplicate heads,
an unsupported revision or a mismatched receipt fail closed. Allocations and
Calendar are derived from that verified effective revision, not from all
historical rows whose original state was confirmed.

Any new revision/head/receipt table or view belongs to the existing booking
storage/schema owner. Its relevant writes must invalidate the same protected
dependency generation. The exact schema manifest, immutable-history rules,
head CAS and current-projection integrity must participate in the final
transaction check. A name-only trigger check is insufficient. The proposal
must remain outside active migrations until separately reviewed and
commissioned; historical schema/receipt evidence is retained.

## 4. Command identity, authority and prerequisites

Each proposed mutation binds the contract version, exact WORK shop, action,
booking ID, original request ID, unique operation ID, expected booking
revision/current fingerprint, authenticated actor, explicit reason, and
normalized input fingerprint. Server time owns commit timestamps. The exact
required capability and bounded input shape are checked before any write.

For a reschedule, also bind the authoritative proposed schedule, venue/IANA
time zone, accepted amendment revision/hash, source reference, applicable
signature/payment-terms evidence and reviewed resource-plan references.
Arbitrary browser dates, a UI status, email equality or matching Shopify
Order fields cannot create this authority.

The existing booking command derives dates from a verifier-minted event
source and accepted agreement. Before implementing reschedule, specify how
the existing source/agreement owners preserve the original inquiry while
issuing the authoritative amendment tuple. Never accept an edited date as an
override of the original immutable request. A quote amendment or customer
acceptance alone does not move the booking.

Recheck merchant authorization after asynchronous work and in the protected
final dependency set. Revocation, shop mismatch, stale expected revision,
unavailable policy or unsupported signer delegation denies the mutation.
An authorized audit reader may inspect historical receipts but does not
thereby acquire permission to replay their actions.

## 5. Reschedule transaction

1. Read the exact current booking, effective revision and matching receipt.
   Verify identity, expected revision, actor and operation/input binding.
2. Read the authoritative approved amendment and its exact acceptance and
   signature prerequisites. Recompute approved payment terms through their
   existing owner; do not reuse stale consent or proof.
3. Read current reviewed plan, crew/equipment/venue facts, directional travel,
   resource review receipts and their validity. Reuse the existing availability
   evaluator with UTC half-open intervals and retained IANA time zone.
4. Evaluate replacement occupancy, including setup, teardown, travel between
   neighboring commitments, shift origins/destinations, downtime, location
   continuity and quantities. Exclude only this booking's own previous
   allocation through server-verified identity in the same transaction; never
   accept a caller-supplied incomplete snapshot or exclusion list.
5. Atomically append the reschedule revision/operation audit, advance the
   current projection by CAS, and replace the effective allocations. Validate
   protected dependency generation, schema and expiry at commit time.
6. Read back the exact committed revision and receipt through the existing
   primary-consistent boundary before presenting success.

The old reservation remains effective until the replacement commits. There
is no release-first interval and no independently committed new reservation.
A conflict, stale agreement/resource proof, authorization change or failed
write leaves the previous schedule and allocations intact. An availability
preview reserves nothing. Same-day and parallel events remain permissible
when verified capacity allows; no whole-date lock is introduced.

Payment received while replacement resources are unavailable produces an
explicit reconciliation result. It neither moves/cancels the existing booking
nor refunds or charges money. A changed neighboring booking/resource record
invalidates the same protected snapshot before either replacement can commit.

## 6. Cancellation and release transaction

1. Verify the exact current booking/revision/receipt, actor, expected revision,
   operation/input binding and the applicable approved cancellation policy.
2. Compute the release from the booking's canonical effective allocations,
   retaining the original plan/resource references and quantities for audit.
3. Atomically append cancellation and release proof and advance the current
   projection to inactive. Active allocations and Calendar then exclude that
   booking through their common verified projection.
4. Read back the exact receipt and resulting effective revision. A failed or
   unknown response is not evidence that resources were released.

Do not delete the original confirmation, request, agreement, signatures,
payment links, conversation history or resource records. Do not require fresh
capacity availability for resources merely being relinquished, or substitute
the old confirmation signature/payment gate for cancellation authorization.
Cancellation requires its own reviewed policy and current booking proof.

Whether cancellation may release resources while a financial dispute or
reconciliation remains unresolved is an open policy, not a default selected
here. Until the applicable rule is approved, return the missing-policy reason
without changing the booking. No refundable amount, fee, forfeiture, deadline
waiver or payment obligation is inferred from a cancellation receipt.

A different operation against an already cancelled revision cannot release
resources again or claim that it performed the original cancellation. Return
the verified current state/no-change or a defined transition conflict. The
original exact operation remains recoverable. Reconfirmation after
cancellation is unavailable until its separate policy is approved.

## 7. Retry, concurrency and uncertain outcomes

| Situation | Required result |
| --- | --- |
| Same operation, actor, action and normalized input | Recover the original durable receipt without another transition, release or calendar effect. |
| Reused operation with changed actor/action/input | Conflict; do not overwrite the original receipt. |
| Two reschedules or cancel versus reschedule at one expected revision | Exactly one current-head CAS winner; loser receives verified current state/conflict and must be reviewed anew. |
| Two bookings compete for replacement capacity | The shared protected read-set/availability check permits only valid allocations. |
| Fault between transition, head and receipt writes | Entire write set rolls back; previous effective booking remains. |
| Lost commit acknowledgment | Preserve operation/input, report unconfirmed, and perform exact authenticated readback. Do not regenerate an ID or assume rollback. |
| Confirmed rollback with changed dependency generation | Only the existing bounded fresh reevaluation rule may retry; unknown batch failures never replay automatically. |
| Original operation recovered after a later reschedule/cancellation | Return its original result and a separately identified current revision/state; never present historical success as current. |
| Permission revoked before recovery | Deny unauthorized read/action; preserve the durable receipt for an authorized reconciliation path. |

Bindings and expiry checks must cover newly introduced lifecycle dependencies
as well as existing agreement, review, resource and merchant authority facts.
Unchanged epoch alone cannot make expired evidence valid. A transaction
committed in D1 cannot lock Shopify against a later refund; financial
observations remain fresh point-in-time proofs with separate reconciliation.

## 8. Payment, signature, consent and guest-claim consequences

Reuse the approved [November 15 payment contract](EVENT_BOOKING_PAYMENT_POLICY.md):
50% deposit with half-cent-up rounding; balance equals total minus deposit;
balance deadline is 17:00 venue-local seven calendar dates before first
reviewed setup, with reminder two calendar dates earlier. Calculate local
calendar dates across DST, not a fixed 168-hour subtraction. Before cutoff,
verified deposit may satisfy the payment prerequisite for explicit confirmation;
at/after cutoff an unconfirmed booking needs full verified payment. Full
payment is required before setup.

Those rules do not yet choose payment treatment for an already confirmed
booking being rescheduled. The Owner must approve how changed dates/amounts,
past deadlines and existing payments affect eligibility. A reschedule cannot
assume the old deposit/signature automatically qualifies the amendment, reset
the deadline as a grace period, transfer a deposit, or invent a fee.

Schedule, setup, venue, amount or agreement changes alter the signed
document/payment-terms fingerprint. Read current approval/signature proof
through the existing authority; Accept is not Sign. Changed one-charge
autopay amount/date/fingerprint requires fresh explicit consent before any
future charge could be eligible. Retain old consent and revocation history;
a new opt-in cannot reset a spent charge claim. This package executes no
charge, refund, invoice, secure-link generation or reminder.

Event guest claims retain the approved source-server issuance plus
604800000-millisecond window in the [event-service contract](EVENT_SERVICE_DOMAIN_CONTRACT.md).
Reschedule, cancellation, archive and receipt recovery neither renew that
deadline nor infer customer ownership from contact details. An expired
unclaimed inquiry remains available to authorized HQ; expiry does not cancel
an event or delete its inquiry. Completed exact-operation claim recovery
remains recovery, not a new claim.

## 9. Audit and privacy

The append-only lifecycle audit binds original booking/request/confirmation
identity; operation/action; expected and committed revisions; before/after
schedule, zone, venue and occupied interval; plan/resource-review references
and allocation quantities; applicable agreement/signature/payment-evidence
references; actor/capability; source-server time; normalized input/result
fingerprints; and explicit reason with bounded private rationale. The release
record identifies exactly which effective allocation set was replaced or
released and which committed transition caused it.

Financial follow-up is recorded as unresolved/reconciliation metadata rather
than an alleged executed refund or waived balance. Audit retention and lawful
redaction/purge rules require their existing data-governance decision; this
contract specifies no retention duration and authorizes no hard deletion.

HQ private audit and customer-visible history have separate allowlists.
Customer readback exposes only the verified customer's own safe booking
status, approved schedule/terms and appropriate explanation. Staff IDs,
resource assignments, costs/margins, signing internals and provider references
remain private. Signed-in A/B/guest boundaries apply after every async read.

No lifecycle action implicitly sends email, SMS, a customer notification or
an external Calendar update. If later commissioned, public request-history
publication must use the existing canonical event writer and an explicit
idempotent projection/reconciliation contract. D1 booking and Google history
are not presumed to commit in one distributed transaction. A local committed
booking receipt cannot be presented as a delivered message or provider event.

## 10. Request/message management has no booking cascade

The pending individual/bulk HQ request and message management work has its
own [action and audit contract](HQ_REQUEST_MESSAGE_MANAGEMENT_CONTRACT.md).
Preserve that separation at both UI and command boundaries.

| Management action | Booking and financial consequence |
| --- | --- |
| Edit request fields, notes or operational labels | No automatic change. Booked schedule/venue/accepted-term edits require an explicit amendment and lifecycle action. |
| Request status becomes Cancelled | Does not invoke booking cancellation; request and booking statuses remain distinct facts. |
| Archive, trash, soft-delete or remove a request | Changes authorized inbox visibility only. Active booking/Calendar and resources remain authoritative. |
| Restore request or message | Restores authorized presentation only; never reacquires capacity or reconfirms a booking. |
| Move folder/category/assignment | No ownership transfer, source-ledger rewrite, event/product reclassification or resource change. |
| Edit/redact/remove a message | Uses conversation audit policy; does not erase booking, acceptance or signature evidence. |
| Bulk action | Preserves per-record authorization, expected revisions, operation identity and honest partial/uncertain results; performs no implicit booking/payment/provider action. |

Existing [`work-request-archive-model.mjs`](../services/jill-order-desk/work-request-archive-model.mjs)
and [`work-request-archive-store.mjs`](../services/jill-order-desk/work-request-archive-store.mjs)
are presentation/soft-archive owners and preserve canonical intake. Their
Cancelled/Completed/Removed labels are not lifecycle command authority. A
request hidden from the inbox must not disappear from the active Calendar
solely because an inbox filter stopped returning it. A future dedicated bulk
booking action would require its own explicit scope; ordinary bulk trash or
archive cannot stand in for it.

When cancelling, archiving or trashing a request leaves a confirmed booking
active, the management preview/result must say so and link to the booking.
Offer its separate Cancel booking action only when implemented and authorized;
otherwise provide the operational next step. Bulk results preserve this
per-booking context.

## 11. Shopify-familiar interaction contract

The Owner's design direction is that the app should feel as though Shopify
thought of it, with a clearer and more useful experience. Use existing
Shopify-compatible HQ primitives and familiar explicit actions; this document
creates no new navigation, visual system or UI implementation.

Present Reschedule and Cancel booking as distinct booking actions, separate
from archive/trash/move. Review shows the current schedule, proposed changes,
resource/terms prerequisites and consequences in plain language. Confirmation
uses the exact action name and identifies the affected booking. No optimistic
success label or Calendar movement precedes verified commit. Pending actions
prevent repeated dispatch; conflicts preserve the draft and show current
confirmed state; uncertain outcomes offer recovery of the same operation.
Keyboard focus, Escape dismissal where appropriate, accessible status
announcements and narrow-screen readability follow existing HQ conventions.

Any optional customer communication remains a separately named, authorized
action with its own queued/sent/delivered truth. Internal implementation
terms, receipts and resource identifiers belong in authorized diagnostic
detail, not in the ordinary customer task flow.

## 12. Business decisions still required

| Unresolved policy | Required decision before the affected behavior can execute |
| --- | --- |
| Reschedule eligibility | Allowed lead times/counts, changed-date eligibility, started/completed events, past deadlines and customer/corporate approval requirements. |
| Reschedule money treatment | Fees, price changes, deposit transfer and how approved payment prerequisites apply to an existing confirmed booking. |
| Cancellation | Cutoffs, fee/refund/forfeiture treatment, weather/force majeure/no-show handling and financial follow-up. |
| Release during a money exception | Whether and under whose authority cancellation may release allocations while financial reconciliation is unresolved. |
| Reopening, partial or emergency actions | Whether they are supported, required lifecycle states and exact resource/financial consequences. |
| Actor and signer authority | Permitted staff capabilities, customer-request versus merchant-commit workflow and supported corporate/delegated signing proof. |
| Authoritative amendment | How existing intake/agreement owners issue a revised schedule/source tuple while retaining original inquiry and immutable accepted history. |
| Audit/customer history | Retention, approved redaction/purge process and customer-safe explanation policy. |

These gaps are explicit blocking results, not opportunities to insert
defaults. They do not reopen the already approved booking storage, HQ
resource sources, seven-day guest claim or original November 15 payment
policy. External sends, operational schema/provider commissioning and
runtime release remain separate from approval of this design.

## 13. Acceptance matrix for later implementation

All rows below are **required future evidence, not results of this document**.
Use actual source owners in local fixtures; record exact source/test results
and separately identify any authenticated WORK/provider evidence.

| Case | Required observation |
| --- | --- |
| Confirmed-only calendar baseline | Inquiry, estimate, Accept, Sign, payment and preview still create no active event. |
| Valid reschedule | One booking ID, one effective confirmed revision, one active calendar event; old allocations replaced atomically and historical confirmation retained. |
| Failed replacement | Insufficient capacity, stale proof or write fault leaves old schedule/allocations/current receipt unchanged. |
| Cancellation | One committed cancellation/release audit; zero active allocations/event for that booking; historical proof retained. |
| Duplicate cancellation/release | Same operation recovers one result; different operation cannot release again or impersonate prior success. |
| Competing lifecycle actions | Independent connections/tabs racing reschedule versus cancel or two reschedules yield one revision winner. |
| Competing bookings | Proposed replacement competing with another booking cannot overallocate crew, equipment or venue. |
| Timing and travel | DST gaps/folds, local deadline changes, midnight/multiday work, setup/teardown, directional journeys, downtime and location continuity use the existing evaluator/policy. |
| Current-resource self exclusion | Replacement excludes only its own canonical previous allocation; all other reservations remain in the complete protected snapshot. |
| Missing/stale/revoked evidence | Deny without mutation; no free capacity or assumed policy from unavailable facts. |
| Changed agreement/signature/consent | Old fingerprint cannot authorize amended terms; Accept is not Sign and a spent charge claim cannot reset. |
| Receipt failure/rollback | Fault at each write boundary leaves no partial transition/head/release/receipt. |
| Lost acknowledgment | Exact readback recovers committed result once; no fresh ID or automatic duplicate write. |
| Recovery after later transition | Historical operation result and current booking revision are distinguished. |
| Projection integrity | Missing/tampered receipt, broken chain or duplicate head returns unavailable rather than false empty/current state. |
| Actor/account boundaries | Wrong shop, unauthorized/revoked staff and customer B/guest cannot read or change A's booking; recheck after async work. |
| Guest expiry | Existing seven-day cutoff and completed-claim recovery stay unchanged; no lifecycle/archive renewal or deletion. |
| Request/message management | Individual/bulk edit/archive/trash/move/restore produce zero implicit booking, allocation, payment, provider or send effects. |
| Financial exception | Money/resource mismatch yields explicit HQ reconciliation; no auto-refund, charge, waiver or false cancellation. |
| Disabled execution | Canonical lifecycle dispatch remains unavailable until approved capability/policy/schema/runtime gates; caller flags cannot bypass. |
| UX and accessibility | Exact action review, pending/error/recovery and committed status; keyboard/focus and 390/768/1440px checks on implemented UI. |

Extend the existing booking, D1, resource-plan, payment, agreement-evidence
and M6 integration fixtures rather than duplicating engines or broad test
harnesses. Relevant owners include
[`test-work-event-booking.mjs`](../scripts/test-work-event-booking.mjs),
[`test-work-event-booking-gate-integrity.mjs`](../scripts/test-work-event-booking-gate-integrity.mjs),
[`test-work-booking-d1.mjs`](../scripts/test-work-booking-d1.mjs),
[`test-workerd-booking-d1.mjs`](../scripts/test-workerd-booking-d1.mjs),
[`test-work-hq-booking-plan.mjs`](../scripts/test-work-hq-booking-plan.mjs),
[`test-work-hq-booking-resources.mjs`](../scripts/test-work-hq-booking-resources.mjs),
[`test-work-event-payment.mjs`](../scripts/test-work-event-payment.mjs),
[`test-work-agreement-evidence-producers.mjs`](../scripts/test-work-agreement-evidence-producers.mjs),
and [`test-work-m6-integrated.mjs`](../scripts/test-work-m6-integrated.mjs).
Add focused no-cascade coverage in the existing request/message owners when
their management implementation changes. Reuse unchanged evidence and rerun
only affected boundaries or required gates.

## 14. Evidence and review boundary

- [Issue #192 and confirmed-only Calendar decision](https://github.com/JILLOnline/JILL-WEB/issues/192).
- [Seven-day/integrated M6 evidence at `f4ec733e`](https://github.com/JILLOnline/JILL-WEB/blob/f4ec733e0dfdab5bb37f15df7b8935a2216105e9/docs/evidence/m6-seven-day-integration-20261116/README.md): local source integration, not lifecycle completion.
- [D1 transaction evidence on inspected `6588f1a8`](https://github.com/JILLOnline/JILL-WEB/blob/6588f1a8ad7f3592778e697f5ffcb7e1a8cce466/docs/evidence/m6-booking-d1-20261115/README.md): original atomic confirmation/readback boundary, not a lifecycle schema test.
- [Agreement-evidence producer proof on inspected `6588f1a8`](https://github.com/JILLOnline/JILL-WEB/blob/6588f1a8ad7f3592778e697f5ffcb7e1a8cce466/docs/evidence/m6-agreement-evidence-20261115/README.md): source signature/consent receipts, not provider dispatch.
- [Approved payment contract at inspected `6588f1a8`](https://github.com/JILLOnline/JILL-WEB/blob/6588f1a8ad7f3592778e697f5ffcb7e1a8cce466/docs/EVENT_BOOKING_PAYMENT_POLICY.md): preserve its settled terms and explicit lifecycle-policy gaps.

Review this contract and its unresolved policy table before implementing
lifecycle writes. The implementation proposal must identify exact existing
owner changes, inert schema/manifest dependencies and focused tests. A source
push does not authorize merge, operational schema, runtime activation,
provider/customer/financial actions, external sends or LIVE/KEEP changes.
Existing Rewards balances/coupons and unrelated domain work remain outside
this lifecycle change.
