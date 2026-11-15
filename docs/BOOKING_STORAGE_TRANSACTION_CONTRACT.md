# Booking storage: required atomic contract

Owner selected the existing WORK D1 boundary on 2026-11-15. Existing event intake remains signed Google WORK. The source adapter is isolated; provider wiring, booking policies and execution remain OFF. This selects storage only, not resource-feed owners or payment/contract policy.

## Transaction that must be supported

One consistent resource/allocation snapshot plus current immutable agreement/head/acceptance references is evaluated by the existing work-event-booking.mjs kernel. Before a new booking can commit, the storage adapter must prove that **none of those dependencies changed** since evaluation. The final validation, all allocations, confirmed booking and exact operation/confirmation-gate receipt must succeed in one atomic transaction, or leave zero partial rows. Booking/request/operation identities must be unique and immutable.

An unchanged operation recovers the existing booking after a lost commit acknowledgment. A changed input cannot reuse the operation. A failed/unknown response is not evidence of rollback; read the original receipt before considering any retry. Readback must verify exact booking/input/gate identities. An available preview creates no reservation or calendar row.

## Selected WORK D1 source adapter

The current generic kernel uses an interactive transaction callback; D1 exposes atomic prepared-statement batches rather than that callback. Its public batch contract is transactional rollback on a failed statement: [Cloudflare D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch).

The source adapter retains the single JavaScript availability evaluator using optimistic serializability: capture a protected dependency generation, run all reads/checks against that generation, then atomically compare it in the write batch. Any booking/resource/travel/agreement/authorization dependency change must invalidate the generation. Failed comparison rejects the entire write set; a fresh bounded reevaluation can return the actual conflict. No same-day lock or second conflict algorithm is needed.

The generation guard alone is insufficient if any relevant write can omit invalidation. A D1 implementation therefore needs storage-owned triggers/constraints, exact immutable read-set checks or equivalent enforced change tracking, plus a primary-consistent readback. D1 sessions can start at the primary and preserve sequential consistency; that alone is not an interactive transaction or capacity lock: [D1 sessions](https://developers.cloudflare.com/d1/worker-api/d1-database/#withsession). Resource reservations may be canonical booking-owned rows/projections, not a second order/payment ledger. The inert schema proposal is under services/jill-order-desk/booking-proposals/0011_work_event_bookings.sql, outside active migrations. Only disposable local fixture databases are initialized; no WORK SQL/migration is applied.

## Resource-source review

| Fact | Existing authoritative source | Current booking integration |
| --- | --- | --- |
| Request date, zone and exact requested venue/services | Signed Google WORK event request adapter | Existing verified proof/reference reused |
| Accepted current agreement and operation | Existing immutable WORK agreement authority | Existing transaction reader reused |
| Crew staffing/availability/time off | None approved for booking | Unresolved; do not infer from merchant role grants |
| Event equipment units/quantity/location continuity | None approved for booking | Unresolved; Shopify sellable inventory is not this authority |
| Venue access/capacity/time constraints | None approved beyond customer-requested details | Unresolved; a requested venue is not permission/availability proof |
| Setup/teardown resource requirements | No approved service/resource plan source | Unresolved; no default duration or staffing invented |
| Directional travel duration and validity | No provider/verified operational source selected | Unresolved; no distance/rate/geocoding dependency added |
| Payment/contract confirmation gate | Owner policy/verifier unselected | Remains blocking/OFF |

Any future fact adapter must identify its authority and source revision, bounded completeness, validity interval, verified shop/resource identity and authenticated readback. Missing, expired, ambiguous or unverified facts must block confirmation. Expiry must also be guarded at transaction commit time: an unchanged generation cannot keep an expired fact valid. Local fixtures are synthetic, not operational facts. Guest claim expiry remains an independent Owner decision.

## Implemented commit and failure boundary

Canonical adapter: services/jill-order-desk/work-event-booking-d1.mjs; exact schema/trigger definitions: work-event-booking-d1-schema.mjs. Existing reservation kernel is the only availability evaluator. A first-primary session reads the protected epoch and dependencies. The final atomic batch validates that epoch, exact required schema/trigger bodies (and absence of unknown protected-table triggers), and the earliest observed source/agreement/fact expiry using database time. It then inserts the immutable booking and exact receipt and removes the transient guard. Allocations are a read-only projection of the booking's needs/occupied interval, so no independently editable reservation copy exists. Calendar still requires a matching committed receipt.

Every relevant fact, booking, receipt, agreement/head/decision/acceptance, commerce intent/link and merchant authority/grant write advances the protected epoch. Confirmations invalidate each other even on independent connections; a bounded fresh reevaluation is permitted only after the named guard proves rollback and a changed epoch is observed. Unknown failures never automatically replay the write batch. Same-operation readback recovers a committed booking after a lost ACK without a second batch. Native D1 counts trigger updates in changes: the four statements must report 1/2/2/1 and fresh primary readback must exactly match booking and receipt hashes.

The adapter is default-OFF and has no default binding, credentials or route. The approved HQ source composition supplies its server-owned fact/review verifier. Resource envelopes require server verification of exact shop/kind/resource/source/revision/hash and validity interval. Missing, stale or unverifiable facts block confirmation. The table above records the pre-approval source review; the later HQ-managed source selection is implemented below. Proposed schema is not commissioned and the existing 0003 boundary is unchanged. No rescheduling/cancellation/release writer is introduced; confirmed records are immutable.


## Approved HQ sources and protected review receipts

Owner selected HQ-managed crew/equipment/venue/travel facts. The existing source-only schema proposal now includes jill_work_booking_fact_reviews, immutable operation receipts protected by the same epoch and exact schema manifest. No active migration changes. Fact edits use expected revision and exact operation/input identity, update the current fact and append its receipt atomically; failures leave neither partial review nor update. Lost-response recovery reads the same operation; a later current revision returns review_superseded rather than presenting old success as current.

The shared transaction adapter stages either resource edit+review or booking+receipt, never both. Both retain final epoch/expiry/schema validation, guarded batch rollback and authenticated current readback. Only the unchanged final-guard path is reused; new writer atomicity/races are tested natively and locally. Reviews are verified within the same session/read set as the booking; any resource, receipt or authorization update invalidates the final booking attempt.

HQ receives resource_review_required and structured reasons: resource_missing, record_needs_review, review_receipt_missing, review_expired, review_not_current, review_superseded, source_unverified, reviewer_authorization_changed, travel_review_missing, travel_schedule_changed, travel_resource_changed, travel_resource_unreviewed, venue_setup_restricted or venue_teardown_restricted. These are private source results, not new customer fields or active routes. Missing payment/contract verification still returns policy_unresolved before reservation. Native/source tests use synthetic confirmation gates only.


## Agreement-bound plan review and HQ readback

`work-event-resources.mjs` now owns resource-plan review/readback alongside the four approved resource sources. It reuses immutable records in jill_work_booking_fact_reviews (kind resource_plan), rather than adding a table, agreement authority or booking status. The canonical D1 adapter provides a receipt-only guarded batch with the same epoch/schema/expiry checks and primary readback. Expected plan revision plus protected dependency generation serialize competing reviews; exact-operation receipts recover without adding another revision. New operation/input conflicts and older superseded review retries do not silently succeed.

Review requires an authenticated authorized HQ actor, a fresh verifier-minted exact request, the existing accepted immutable agreement/current-head reader and an explicit resource plan. It compares the explicitly reviewed resource receipt/revision/hash/expiry set against the verified current snapshot, so a resource update cannot be silently accepted. Stored binding includes original request/customer/source identity, exact accepted agreement/hash/acceptance operation, event instants/zone/venue digest, needs/quantities and setup/teardown, plus reviewed crew/equipment/venue/travel references. It creates only a private review receipt, never reservations, bookings or calendar events. No service-name defaults are inferred.

`readHQWorkBookingResourcePlan` performs no durable writes. Its private result distinguishes verified, needs_review, denied and unavailable, always with booking/calendar permissions false. Specific issues identify resource_plan_missing/superseded/expired, agreement_superseded or accepted_agreement_unverified, request_source_changed, event_schedule_changed, event_location_changed, resource_requirements_changed, resource_review_changed/added and the existing detailed resource/travel review reasons. Availability is a preview through the unchanged evaluator, not a reservation promise. A newer unaccepted agreement head invalidates old acceptance proof rather than falling back to the earlier version.

The HQ storage composition additionally requires the current plan during the private reservation transaction. It rereads the plan and exact resource references; the plan expiry joins the existing final deadline and any review/source/authority update advances the protected epoch. Final capacity remains inside the existing booking kernel/transaction. Prior readback is never a bypass token; it cannot change booking status or activate booking.confirm. New source tests cover exact match, actual current-head supersession, changed reviews, unauthorized access, schedule/location/expiry and stale-plan reservation denial. Existing resource/D1 evidence remains reused.


Approved payment policy is now source-implemented in work-event-payment.mjs; see EVENT_BOOKING_PAYMENT_POLICY.md. Gate evidence restricts the existing final D1 deadline, including the exact pre-cutoff deposit boundary. Payment/signature are refreshed before staging the confirmed booking, after reviewed-plan/resource/capacity checks. Paid-but-unavailable results route to HQ reconciliation without a booking/calendar row. This adds no payment store or migration; real signature/consent receipt producers and commissioned financial execution remain absent. Guest expiry is still undecided.


The signature/consent producer gap is now source-closed in the immutable agreement authority. Its inert jill_work_agreement_evidence receipt table joins the existing protected epoch/read set and immutable-trigger manifest; receipt-only writes reuse the same batch guard/readback. Revocations/supersession therefore invalidate concurrent reservation observations. Active migrations and 0003 remain unchanged/HOLD. No source receipt can enable the canonically disabled booking or autopay dispatcher. See EVENT_BOOKING_PAYMENT_POLICY.md for exact signer/consent restrictions and remaining runtime/financial dependencies.
