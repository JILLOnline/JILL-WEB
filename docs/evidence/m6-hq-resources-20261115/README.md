# M6 HQ-managed resource source handoff — SOURCE READY

Parent d7c1fd6e, built on storage 39940127 and its evidence-only descendants. Owner approved the HQ-managed crew, equipment, venue and reviewed travel source model. No operational records, provider call, deployed grant/flag, migration or booking was created.

## Implemented boundary

work-event-resources.mjs validates and source-edits the existing current fact register through expected revisions and exact operation identity. An immutable review receipt and fact update commit atomically using the existing D1 final schema/epoch/expiry guard. Owner or explicitly granted active staff use the canonical verified-online-session/merchant policy; no roles or authentication system are duplicated. The module and its storage factory default OFF and have no route or provider binding.

Crew shifts and time-off, usable equipment/location windows/downtime, verified venue digest/access/capacity/setup/teardown windows, and request-specific directional travel use the same snapshot. Travel duration is explicit base plus explicit approved buffer; receipt-backed schedule and resource/endpoint revisions invalidate old reviews after changes. The reservation read set verifies current review receipts, reviewer authority, revisions and expiry; dependency triggers invalidate a concurrent edit. Specific private review reasons return to future HQ consumers, without adding customer payloads or UI.

The schema changes only booking-proposals/0011_work_event_bookings.sql and its canonical schema-definition module; active migrations and 0003 guards are unchanged. The receipt table is an audit/operation proof, not a second resource or booking database. Existing allocation evaluator, booking identity, lost-ACK algorithm and confirmed-only calendar authority are reused.

## Focused results

- final-checks.json: actual source adapter against SQLite/D1-shaped clients PASS for Owner/explicit staff edit/denial/revocation, expected revisions, exact-operation retries, pending/expired/superseded review, venue setup restriction, directional buffered travel, changed schedules/locations and an independent-connection resource edit racing confirmation. Zero stale booking/allocation remains. Public confirmation stays permission_denied under the existing OFF policy.
- native.txt: narrow native LOCAL workerd D1 PASS for the new review writer, receipt-failure rollback and independent primary-session update racing a confirmation. Synthetic remote=false bindings only; local server permission was approved.
- Merchant identity/roles/cross-shop regression and Custom Order contract guard PASS once (final-checks.json), because this package extends the canonical authorization policy.
- Initial development evidence retained: focused.json and diagnostic.txt identify SQLite null-prototype row normalization needed for canonical hashing. initial-policy-expectation.txt records the test expectation correction to the existing public permission_denied result; no production policy was changed to force it. Affected focused checks were rerun after correction. No full suite/build or unrelated visual check repeated.
- Existing 39940127 D1 capacity, lost-ACK, rollback and general contention evidence is reused from ../m6-booking-d1-20261115/. Native coverage here is limited to the newly changed resource writer/schema boundary.

## Remaining dependencies / holds

An agreement-bound approved service resource-plan readback remains a separate engineering dependency; this four-source package does not infer resource quantities or setup durations from service names. Venue capacity retains the existing concurrent-reservation contract, not an unsupported legal/attendee-capacity certification. Payment/contract gate and guest claim-expiry policy remain Owner decisions. Runtime commissioning, real source data and authenticated WORK acceptance are unavailable/HOLD.

Booking/provider/financial execution and Contact OFF; M0/0003/WORK HOLD. Only confirmed canonical bookings with matching committed receipts appear as calendar events. Rewards v13 untouched; Levels deferred. Existing branches/source checkpoints and dirty worktrees are preserved. No pushes, merges, deployment, active migrations or provider operations occurred.
