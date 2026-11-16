# Event-service request and booking boundary — version 1

Authority: active master #152, Events #192 and dashboard #203; approved scope addendum at source commit `580a944e`, `docs/JILL_EVENTS_AND_CONFIRMED_CALENDAR_SCOPE_20261111.md`. Current Owner instruction authorizes source engineering after M5 integration. E0 plus the source-only event-intake/claim adapter: no runtime intake, booking, financial or calendar activation.

## Single owners and compatibility

The existing unified inquiry bridge owns this versioned internal request-kind/capability query. It is not an authentication service or ingress. Legacy signed transport kind `custom_order` remains unchanged and maps to business kind `custom_product` only after the existing receipt verifier minted the source reference. Contact remains a distinct inquiry ledger and cannot be reclassified as either product or event service. Existing product IDs, ownership, revisions, signatures, customer routes and request-event history remain unchanged.

Known business kinds: custom_product and event_service. Unknown/mixed kinds fail closed. The Owner selected the existing signed Google WORK request authority for event inquiries. The typed event adapter is source-built but remains unrouted/OFF; discovery therefore reports the selected source/adapter with provider dispatch unavailable. A product receipt, typed event date, email, customer claim, staff boolean or matching Shopify order cannot manufacture event-service intake provenance. Guest product references retain existing merchant-only visibility. Event guests need exact-inquiry proof of possession plus a verified Shopify Customer Account, with one immutable claim operation; submitted email is contact data only.

| Fact | Authority / boundary |
| --- | --- |
| Existing product request / customer association | Existing signed Google WORK QA intake and immutable owner proof |
| Event inquiry | Existing signed Google WORK Submissions/CustomOrderOwners/CustomOrderEvents via the versioned event adapter; no product schema/guest-rule rewrite |
| Estimate, published terms and customer decision | Existing Quote Studio / immutable agreement owner; event service-line/native calculation support still needs an approved adapter, not another estimator |
| Customer identity, Order/payment/fulfillment observations | Existing verified Shopify boundaries; no customer/payment directory |
| Booking confirmation and allocations | One JILL booking domain; existing WORK D1 storage selected, approved policy/resource feed owners still unresolved |
| Calendar | Read-only projection of that booking authority, never a parallel event ledger |

## Separate facts; no automatic transitions

Inquiry, estimate draft/publication, exact customer decision, native Shopify payment observation and explicit merchant booking confirmation are independent facts. Acceptance or PAID never confers booking/calendar capability. The E0 query returns no calendar event and all booking/financial actions false, including when callers supply confirmed/paid lookalikes. Existing CustomOrderEvents are request conversation/history, not booked Events.

Future booking lifecycle: unconfirmed → explicit confirmed → rescheduled under the same durable booking identity, cancelled, or completed. This describes separate future commands, not a state machine implemented here. Only genuinely confirmed bookings may enter an active Events calendar; completed historical views retain prior confirmed identity, cancelled bookings leave the active calendar with audit retained. Staff closures/time-off/equipment downtime are a distinct availability overlay. No inquiry, estimate, tentative hold, acceptance, invoice or payment observation is an event row.

## Preconditions before a real confirmation command

- Current exact request/approved agreement identity, revision/hash, verified customer and authorized merchant operation receipt. Reuse established ownership/retry/readback contracts.
- Explicit approved payment/contract/deposit policy and authoritative Shopify proof where that policy requires it. No assumed deposit, paid-in-full threshold or corporate terms.
- Atomic allocation and conflict check for verified staff/assistants, equipment quantities, venue restrictions, setup/breakdown and travel buffers. Model UTC intervals with retained venue IANA timezone; Jacksonville/Ocala local interpretation is America/New_York. DST, midnight/multi-day, stale availability, concurrent approvals and unavailable resources fail closed. Same-day bookings may coexist only with sufficient verified capacity.
- Durable booking ID and allocation/audit transaction, exact-operation retry and authenticated readback, stable reschedule identity, cancellation release and payment/availability exception handling. No speculative quote/date lock and no automatic refund/booking on conflict.

No numeric travel buffers, capacity, lead times, rates, deposit/cancellation/weather policies or storage schema is chosen here. The event intake owner and proof/account binding contract are now selected and source-built. Event guest claims now use the approved seven-day source-server issuance deadline; callers cannot configure a longer window. This event policy does not change Contact or the shared legacy maximum. Booking storage and payment/contract policy are separate later decisions. Event service pricing/native Shopify mapping is a separate E1 adapter into the existing quote owner.

## Executable E0 result

`describeWorkCustomRequestKind` exposes a frozen version-1 capability description. `planWorkCustomRequestRead` reuses the existing minted-receipt visibility boundary, preserves exact verified product request identity/revision and A/B/guest isolation, recognizes event-service unavailability and creates no new truth. No network, storage, route, provider command, media, notification, booking or calendar write is possible. Tests extend the existing focused unified inquiry suite; broader integrated M1–M5 checks remain unchanged and reused.


## Source-only event intake and claim protocol

`backend/work-event-intake.mjs` owns the normalized version-1 event inquiry: stable jill:event UUID, original submission operation UUID, explicit-offset requested start/end plus venue IANA zone, venue/address/access notes, allowed selected services, contact fields and notes. Canonical key/service ordering makes same-payload fingerprints deterministic. Local-time/offset agreement rejects invalid dates and DST gaps; explicit offsets distinguish DST folds. Initial Jacksonville/Ocala times use America/New_York; other inquiries retain a valid canonical IANA zone/UTC without promising service coverage. No price, radius, lead time or availability is guessed.

The existing Shopify app-proxy verifier authenticates the submission shop, never its customer. An optional existing Customer Account JWT supplies the only initial signed owner; guests remain unowned. Claim commands always require that JWT. Existing rate-limiting is mandatory, and identity is rechecked after async work. No new public endpoint or default network transport exists. All modes remain default OFF; the separate private Google source function also requires WORK QA and an absent-by-default event flag.

Commands and challenged receipts use domain-separated HMACs with the existing Google gateway secret. They bind exact request/operation/actor/input/claim digest, timestamp and nonce. The source-only Google adapter reuses the existing script lock, original Submissions row, owner ledger and request-event history. It creates no sheets. Operation IDs are checked globally; different input, initial actor or reused ID conflicts fail closed. The first immutable source row includes the original operation, proof digest and fixed expiry. Partial writes recover that same row/operation; a successful ACK alone is not intake or ownership confirmation. Fresh signed readback is mandatory.

The shared claim primitive preserves legacy Contact digest bytes while event proof hashes also bind the exact inquiry ID. Only the first unexpired event-guest claim can attach an account. Its exact receipt is persisted before owner attachment, so interrupted attachment can be completed only by the original account/operation. A second account or a new operation cannot reuse the secret. A completed same-operation retry remains recoverable after expiry without creating a new claim or deadline; every new claim is denied at or after the original cutoff. Product guest retroclaim rules are unchanged. Original source hash/request ID survive binding; new claim events advance the canonical source revision without rewriting the intake.

`workEventQuoteSource` accepts only fresh verifier-minted authorized read proofs and returns the existing immutable Quote Studio source tuple plus read-only requested event context. The shared private quote boundary recognizes this typed binding while preserving its merchant/account authorizers. Guest/unconfirmed, copied, stale or unavailable proofs do not become customer agreements. Tests use an explicitly supplied synthetic native calculation to verify this handoff; event service SKU/pricing/native calculation policy is still a separate next dependency, not inferred from service names.

Booking, calendar, resources, payments and notifications remain disconnected. The required booking policies/atomic allocation gates above are unchanged.


## Source-only availability and atomic reservation contract

`services/jill-order-desk/work-event-booking.mjs` owns one availability evaluator and a private transaction kernel. Existing verifier-minted event reads supply immutable requested UTC instants, retained IANA zone and exact venue digest; existing accepted agreement/current-head/operation readers verify the same request, customer, revision and source fingerprint. Setup/teardown and required resource IDs/quantities must be explicitly supplied by an authorized resource plan; there are no inferred defaults or chosen staffing/payment policies.

Protected booking-resource snapshots contain unique resource IDs, crew/equipment/venue kind, explicit capacity, verified availability windows with origin/destination venue and separate unavailability blocks. Venue resource digest must match the exact requested venue. Directional travel facts have explicit durations and validity intervals; missing/ambiguous facts are unavailable, never zero. Same venue requires no inter-venue travel. Shift coverage includes setup/teardown and travel from/to its verified origin/destination; relocation between commitments must fit too. UTC intervals are half-open, so boundary-adjacent same-location work can coexist when no explicit buffer is required.

Co-located resource quantity checks use peak concurrent demand rather than summing the whole day. Distinct crews/equipment can support parallel events; there is no date-wide lock. Mobile pooled equipment is conservatively dedicated across conflicting journeys because individual unit interchangeability/location continuity is not proven; explicit unit resource identities permit more precise planning. Unknown or incomplete snapshots fail closed. A successful preview is not a reservation.

The storage interface MUST run the entire callback as one serializable read/write transaction with rollback on exception and unique operation/booking/request keys. It supplies the existing agreement DB adapter and protected resource/booking/receipt snapshot on that same transaction. Confirmation rereads current agreement and resource facts under that lock immediately before the booking and exact-operation receipt inserts; readback is checked before commit. Same-operation recovery returns the original booking without reserving again; changed inputs or another booking for the request conflict. Failed writes roll back both records; lost commit ACK recovers by exact receipt.

No production storage adapter or new migration/schema is provided. SQLite is a test-only implementation of this required interface, verified with independent concurrent connections, not a claim that an interactive callback is already supported by WORK D1. A future D1/other approved adapter must independently prove equivalent atomicity before commissioning. No separate calendar table, quote engine, financial state machine or customer store is introduced.

The real booking dispatcher checks the canonical disabled booking.confirm policy and never reaches storage or gate verification. The private kernel additionally requires an opaque current agreement-bound confirmation-gate receipt from a future approved policy verifier; that verifier is absent. Local tests supply a clearly synthetic gate, not a rule that PAID, a deposit or a signed contract is sufficient. Guest claim expiry is now approved at seven days; payment/signature requirements and receipt source contracts are recorded in EVENT_BOOKING_PAYMENT_POLICY.md. Runtime verification remains a separate commissioning gate.

The internal calendar query projects only canonical state=confirmed bookings with matching committed operation receipts and the same persisted confirmation-gate fingerprint; inquiries, accepted terms, payment observations and cancelled records produce no active Events. A confirmed-looking row lacking proof makes the source unavailable rather than fabricating an empty calendar. Actual booking/calendar/provider execution remains OFF.

Booking storage source adapter and inert schema: see BOOKING_STORAGE_TRANSACTION_CONTRACT.md. No provider binding, migration or execution is activated.


## HQ-managed resource source composition (source only)

Owner approved HQ-maintained crew shifts/time-off, usable equipment/location/downtime, verified venue access/capacity/setup/teardown windows and reviewed directional travel. `work-event-resources.mjs` is the canonical authenticated review/edit/verifier owner; it composes the existing D1 adapter. Exact current review receipts, revisions, validity, reviewer authorization and resource/travel dependencies participate in the final serializable reservation check. HQ gets specific private review-denial reasons. An inquiry/acceptance/payment or reviewed availability record still creates no booking/calendar entry.

Travel duration is explicit reviewed base plus explicit approved buffer. The review binds the actual inquiry/agreement schedule, resource requirements, direction and current endpoint/resource revisions; no stale-location or changed-schedule allowance is reused. No provider or numeric buffer default is invented. Source tables remain an inert proposal and default-OFF functions remain unrouted. See BOOKING_STORAGE_TRANSACTION_CONTRACT.md and BOOKING_RESOURCE_SOURCE_DECISIONS.md for source limits and remaining plan/policy dependencies.


## Approved seven-day event guest claim expiry

The signed Google WORK intake owner records issued_at_ms and expires_at_ms once when the original intake is created under its existing source lock. Expiry is exactly issuance plus 604800000 milliseconds (seven elapsed days), not a client timestamp, retry time, seven local calendar dates or an auth-receipt freshness timestamp. Node serializes this approved duration and rejects conflicting configuration; the source independently checks it. New ownership claims at or after cutoff are denied using the server clock inside the locked claim path. Exact-inquiry proof and verified Shopify account ownership checks are unchanged.

Submission replay, interrupted write recovery and completed same-operation claim readback preserve original server issuance/deadline/receipt. Recovering a claim durably accepted before expiry is not authorization for a new claim; another operation/account cannot reuse it. Existing legacy records use their original server submitted_at when an explicit issuance field is absent; the effective cutoff is never later than their stored deadline or the seven-day bound. No existing row is rewritten or deadline extended.

Expiry affects the right to bind an account, not inquiry retention. The canonical inquiry remains in Submissions with its same ID/raw hash, and authorized HQ reads remain available even when an unclaimed inquiry has expired. No owner is inferred from contact email, and an expired unclaimed inquiry is not exposed as that customer's request.

The local integrated checkpoint from 04f55c30 carries the actual signed intake/claim proof into the existing immutable agreement, reviewed resource plan, explicit signature producer/readback, mocked native payment evidence and D1 reservation kernel. Failed reservation writes leave calendar empty; one committed booking appears once, including same-operation retry. This is SOURCE integration evidence only. Booking/provider/autopay execution remain OFF; WORK and 0003 remain HOLD, with no provider commissioning or migration.
