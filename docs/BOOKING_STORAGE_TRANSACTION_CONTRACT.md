# Booking storage: required atomic contract

Authority is pending an explicit Owner choice. Existing event intake remains signed Google WORK; that decision did not select booking storage. Current provider dependencies, routes and booking policy remain OFF.

## Transaction that must be supported

One consistent resource/allocation snapshot plus current immutable agreement/head/acceptance references is evaluated by the existing work-event-booking.mjs kernel. Before a new booking can commit, the storage adapter must prove that **none of those dependencies changed** since evaluation. The final validation, all allocations, confirmed booking and exact operation/confirmation-gate receipt must succeed in one atomic transaction, or leave zero partial rows. Booking/request/operation identities must be unique and immutable.

An unchanged operation recovers the existing booking after a lost commit acknowledgment. A changed input cannot reuse the operation. A failed/unknown response is not evidence of rollback; read the original receipt before considering any retry. Readback must verify exact booking/input/gate identities. An available preview creates no reservation or calendar row.

## Existing WORK D1 candidate — not selected by this document

The current generic kernel uses an interactive transaction callback; D1 exposes atomic prepared-statement batches rather than that callback. Its public batch contract is transactional rollback on a failed statement: [Cloudflare D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch).

A candidate adaptation can retain the single JavaScript availability evaluator using optimistic serializability: capture a protected dependency generation, run all reads/checks against that generation, then atomically compare it in the write batch. Any booking/resource/travel/agreement/authorization dependency change must invalidate the generation. Failed comparison rejects the entire write set; a fresh bounded reevaluation can return the actual conflict. No same-day lock or second conflict algorithm is needed.

The generation guard alone is insufficient if any relevant write can omit invalidation. A D1 implementation therefore needs storage-owned triggers/constraints, exact immutable read-set checks or equivalent enforced change tracking, plus a primary-consistent readback. D1 sessions can start at the primary and preserve sequential consistency; that alone is not an interactive transaction or capacity lock: [D1 sessions](https://developers.cloudflare.com/d1/worker-api/d1-database/#withsession). Resource reservations may be canonical booking-owned rows/projections, not a second order/payment ledger. This is a source design proposal only; no SQL/migration is applied.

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
