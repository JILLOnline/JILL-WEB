# M6 agreement-bound resource-plan readback — SOURCE READY

Parent source be4540bb via evidence-only 2bfe223c. Existing canonical owners and all prior branches are preserved. No provider call, operational database action, flag, grant, route, migration, booking or calendar write occurred.

The source-resource owner now reviews an explicit plan against the existing accepted immutable agreement and verified resource snapshot. It binds the exact request/source/customer/acceptance revision/hash, event time/zone/venue, required resource quantities/setup/teardown and current review receipts/revisions/hashes/expiries. The reviewed set must explicitly match the current snapshot; changes are not silently accepted. Existing immutable review receipts store plan revisions with expected revision/operation identity under the existing D1 epoch guard. No new table, authentication mechanism, capacity calculator or booking state is added.

HQ readback uses the existing online merchant authorization and primary-consistent D1 transaction. It reports verified/needs_review/denied/unavailable, specific dependency issues and an availability preview; confirmation/calendar capability remains false. It stages no write. The existing reservation transaction additionally requires a current matching plan for HQ composition, observes plan expiry and reruns capacity checks. A prior verified readback cannot skip those checks.

## Focused evidence

- focused.json: PASS actual local adapter/module for exact current match, superseded authoritative agreement head, changed resource review and unauthorized read. Also covers explicit plan receipt retry/conflict/supersession, schedule/location/expiry invalidation, no booking/allocation from readback, stale-plan reservation denial and an exact plan checked inside the canonical reservation transaction with a synthetic policy gate.
- native.txt: PASS narrow native LOCAL D1 check for the new receipt-only guarded batch, idempotent readback and verified HQ projection. Existing synthetic remote=false bindings only. No booking or transient guard remains.
- initial-expiry-fixture.json retains the first test attempt: the fixture advanced time beyond the signed source proof's existing two-minute validity while testing plan expiry. The fixture was corrected to expire the plan within that established proof lifetime; no production proof window or assertion was weakened. The affected focused pass was rerun.
- Reused evidence: ../m6-hq-resources-20261115/final-checks.json and native.txt; ../m6-booking-d1-20261115/final-checks.json and native-d1-final.txt. No unchanged resource/D1 full suite, HQ build, visual exercise or unrelated audit repeated. Existing authorization semantics and schema are unchanged.

## Remaining boundaries

This package is source-ready, not authenticated WORK acceptance. Payment/contract policy and guest claim expiry still need Owner decisions. Reschedule/cancellation/resource-release audit and event-service pricing/native mapping remain separately scoped M6 lifecycle/E1 dependencies; no automatic refund, booking or financial action is introduced. Booking/provider/financial execution and Contact remain OFF. Only confirmed canonical bookings project to calendar. M0/WORK/0003 HOLD; Rewards v13 untouched, Levels deferred.
