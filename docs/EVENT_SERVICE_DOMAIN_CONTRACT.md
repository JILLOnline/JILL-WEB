# Event-service request and booking boundary — version 1

Authority: active master #152, Events #192 and dashboard #203; approved scope addendum at source commit `580a944e`, `docs/JILL_EVENTS_AND_CONFIRMED_CALENDAR_SCOPE_20261111.md`. Current Owner instruction authorizes source engineering after M5 integration. E0 only: no runtime intake, booking, financial or calendar activation.

## Single owners and compatibility

The existing unified inquiry bridge owns this versioned internal request-kind/capability query. It is not an authentication service or ingress. Legacy signed transport kind `custom_order` remains unchanged and maps to business kind `custom_product` only after the existing receipt verifier minted the source reference. Contact remains a distinct inquiry ledger and cannot be reclassified as either product or event service. Existing product IDs, ownership, revisions, signatures, customer routes and request-event history remain unchanged.

Known business kinds: custom_product and event_service. Unknown/mixed kinds fail closed. The event kind is discoverable but unavailable: no canonical event intake owner/adapter has yet been selected. A product receipt, typed event date, email, customer claim, staff boolean or matching Shopify order cannot manufacture event-service intake provenance. Guest product references retain existing merchant-only visibility; event guest intake/account claim policy is an explicit prerequisite, not guessed.

| Fact | Authority / boundary |
| --- | --- |
| Existing product request / customer association | Existing signed Google WORK QA intake and immutable owner proof |
| Event inquiry | Separate versioned adapter into an explicitly selected canonical request owner; selection pending |
| Estimate, published terms and customer decision | Existing Quote Studio / immutable agreement owner; event service-line/native calculation support still needs an approved adapter, not another estimator |
| Customer identity, Order/payment/fulfillment observations | Existing verified Shopify boundaries; no customer/payment directory |
| Booking confirmation and allocations | One JILL booking domain; storage and approved policy not yet selected |
| Calendar | Read-only projection of that booking authority, never a parallel event ledger |

## Separate facts; no automatic transitions

Inquiry, estimate draft/publication, exact customer decision, native Shopify payment observation and explicit merchant booking confirmation are independent facts. Acceptance or PAID never confers booking/calendar capability. The E0 query returns no calendar event and all booking/financial actions false, including when callers supply confirmed/paid lookalikes. Existing CustomOrderEvents are request conversation/history, not booked Events.

Future booking lifecycle: unconfirmed → explicit confirmed → rescheduled under the same durable booking identity, cancelled, or completed. This describes separate future commands, not a state machine implemented here. Only genuinely confirmed bookings may enter an active Events calendar; completed historical views retain prior confirmed identity, cancelled bookings leave the active calendar with audit retained. Staff closures/time-off/equipment downtime are a distinct availability overlay. No inquiry, estimate, tentative hold, acceptance, invoice or payment observation is an event row.

## Preconditions before a real confirmation command

- Current exact request/approved agreement identity, revision/hash, verified customer and authorized merchant operation receipt. Reuse established ownership/retry/readback contracts.
- Explicit approved payment/contract/deposit policy and authoritative Shopify proof where that policy requires it. No assumed deposit, paid-in-full threshold or corporate terms.
- Atomic allocation and conflict check for verified staff/assistants, equipment quantities, venue restrictions, setup/breakdown and travel buffers. Model UTC intervals with retained venue IANA timezone; Jacksonville/Ocala local interpretation is America/New_York. DST, midnight/multi-day, stale availability, concurrent approvals and unavailable resources fail closed. Same-day bookings may coexist only with sufficient verified capacity.
- Durable booking ID and allocation/audit transaction, exact-operation retry and authenticated readback, stable reschedule identity, cancellation release and payment/availability exception handling. No speculative quote/date lock and no automatic refund/booking on conflict.

No numeric travel buffers, capacity, lead times, rates, deposit/cancellation/weather policies or storage schema is chosen here. The immediate next dependency is selecting the event intake source adapter and approved guest binding contract. Booking storage and payment/contract policy are separate later decisions. Event service pricing/native Shopify mapping is a separate E1 adapter into the existing quote owner.

## Executable E0 result

`describeWorkCustomRequestKind` exposes a frozen version-1 capability description. `planWorkCustomRequestRead` reuses the existing minted-receipt visibility boundary, preserves exact verified product request identity/revision and A/B/guest isolation, recognizes event-service unavailability and creates no new truth. No network, storage, route, provider command, media, notification, booking or calendar write is possible. Tests extend the existing focused unified inquiry suite; broader integrated M1–M5 checks remain unchanged and reused.
