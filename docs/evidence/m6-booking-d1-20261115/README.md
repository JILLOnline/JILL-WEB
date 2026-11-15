# M6 selected WORK D1 booking storage — SOURCE READY

Owner selected existing WORK D1 following the pending-decision checkpoint e8eaaf1b. Parent availability source b418443b and all prior M1–M5 references remain preserved. No provider calls, remote reads/writes, migration execution, route/flag activation or calendar entry occurred.

Canonical source: services/jill-order-desk/work-event-booking-d1.mjs, work-event-booking-d1-schema.mjs, and the reservation kernel's transaction expiry metadata. Inert schema proposal: services/jill-order-desk/booking-proposals/0011_work_event_bookings.sql (not active migrations). Existing conflict algorithm and operation identity remain the only owners. Derived allocations cannot outlive or diverge from the atomic booking/receipt commit. A bounded fresh evaluation follows only a proven rolled-back version conflict; unknown results require same-operation readback.

## Focused evidence

- final-checks.json: actual adapter on independent SQLite connections PASS; competing scarce-resource confirmations, same-operation race, same-day sufficient capacity, receipt failure rollback, lost-ACK recovery without another batch, missing/expired/forged facts, trigger drift and DB-time expiry denial. Merchant auth and Custom Order domain guard PASS once.
- native-d1-final.txt: actual local workerd D1 PASS, using only the existing synthetic remote=false binding. Native schema/triggers, independent sessions contention, atomic rollback after booking insert and lost-ACK same-operation recovery are verified.
- adapter-tests.json: initial SQLite pass retained. Native setup/sandbox failures and pre-correction failures are retained in native-setup-attempt.txt, native-d1.txt, native-d1-authorized.txt, native-d1-diagnostic.txt and native-d1-metadata.txt. The initial native failure exposed D1's trigger-inclusive changes (1/2/2/1); adapter and fixture accounting were corrected and affected passes rerun. No unrelated suite repeated.
- Existing availability equipment/travel/venue/interval evidence is reused from ../m6-booking-availability-20261115/. Validated M5 integration/build evidence is unchanged and reused.

The local server needed sandbox permission for loopback listening; automatic review approved that local-only operation. No approval rejection was bypassed. Machine paths are sanitized in committed logs. Documentation-only housekeeping followed final tests; git diff --check passes.

## Remaining dependencies

Operational crew schedules, event equipment, venue access/capacity, authoritative setup/teardown service requirements and directional travel source owners/verifiers are unapproved. No production verifier or fallback is installed. Missing/stale/unverifiable facts fail closed. Owner payment/contract confirmation requirements and guest claim expiry remain undecided. Schema commissioning and any authenticated WORK verification require separate authorization; existing 0003 guard is unchanged and HOLD.

Storage adapter SOURCE READY is not operational booking readiness or WORK acceptance. Booking/provider/financial execution and Contact remain OFF. Only confirmed bookings with matching committed receipts can project to HQ Calendar; inquiry/acceptance/payment alone cannot. M0/0003/WORK HOLD; Rewards v13 untouched and Levels deferred. Next task is to resolve authoritative operational fact owners and confirmation policy before wiring any provider; no speculative feed or new booking lifecycle is introduced.
