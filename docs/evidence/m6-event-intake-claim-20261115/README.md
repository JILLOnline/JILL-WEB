# M6 canonical event intake + exact-inquiry guest claim — SOURCE READY

Parent: `542d9bd8` (M6 E0 result/evidence), ultimately validated M1–M5 reference `8a9f4dcf`. One isolated source package. Owner decision during this task: **Existing signed Google WORK request authority**. No second request/customer/quote/payment database, provider or credentials introduced.

## Implementation

- Typed event validation/normalization in work-event-intake.mjs: exact version/IDs, explicit-offset start/end/IANA zone, venue, allowed service set and bounded contact/notes; invalid date/DST gaps/venue-zone mismatches rejected. DST folds use explicit offsets. Canonical object/service ordering and UTC aliases retain deterministic input fingerprints. Contact email is never identity.
- Default-OFF authenticated command adapter: existing app-proxy shop verification plus optional existing account JWT for submission; JWT mandatory for claims; existing Owner/registry boundary for merchant reads. Rate limiting and repeated identity checks around async work. No HTTP route, actual endpoint binding or default transport.
- Source-only private Google handler reuses real canonical Submissions/CustomOrderOwners/CustomOrderEvents helpers under the existing script lock. No new sheets or production-file change. It records immutable input/source identity and original receipt, checks global operation IDs, recovers partial append/owner interruptions and requires independently challenged signed readback. Both Node and Google gates OFF by default; the Google function is not registered in doPost.
- Shared claim hash/constant-time primitive extracted from Contact with identical legacy bytes; event domain additionally binds inquiry ID. Expired/new-operation/competing account claims fail closed. The exact claim receipt precedes owner attachment, allowing only that account/operation to recover an interrupted commit. Same-operation completed retry works after expiry; no account reassignment. Guest submission retries do not reveal a later owner's GID.
- Fresh minted source read maps to the existing authorized immutable Quote Studio boundary with the same request ID/source digest and current revision. Original requested date/venue/services remain bound by the immutable source. The existing product Quote Studio calculator/storage is reused; the fixture supplies an explicit synthetic native product/service calculation, not guessed event pricing. No booking/calendar/financial action is enabled.

## Verification

Final focused package test PASS (final-package-test.json): actual Node auth/normalizer/HMAC adapter ↔ actual Google source plus extracted existing helpers in VM with local in-memory Sheets ↔ existing private authorized Quote Studio publication with local SQLite. Cases cover date/IANA/DST/service validation, deterministic retries, A/B/guest isolation, expired/replayed/competing proof, stable original claim revision vs current history, global op collision, partial source/owner/history writes, lost ACK/readback, tampered signatures/IDs, stale packets, source OFF/lock failure, unchanged product guest prohibition and zero booking/calendar authority.

The first package run exposed a rejected readback promise escaping the async catch. It was corrected with awaited readback; the failure and affected reruns are preserved. Final source checks include narrow expired app-proxy, canonical UTC and key-order regressions. Contact claim compatibility, existing quote source security and E0 inquiry tests plus account/Custom Order guards all PASS (affected-checks.json). Unchanged M1–M5 integration/build/visual evidence reused; no broad suites or screenshots.

All provider clients are local mocks/VM; no actual Google/Shopify/D1 reads or writes, migrations, source publication or route activation. Evidence output is sanitized; no real tokens, customer records or machine paths. Rewards v13 file unchanged; only existing primitives are extracted/read, not executed against a provider.

## Remaining decisions / dependencies

The canonical intake owner decision is resolved. Before commissioning, choose the explicit claim-expiry window (claimTtlMs required; no new default; existing Contact maximum bounds it), independently verify the source/router/header/permission gates and approve any actual provider wiring. No such operation is authorized or performed.

Next M6 source dependency: event-service deliverable/Shopify native calculation mapping into the existing Quote Studio; service labels alone do not authorize pricing/SKUs. Booking confirmation still requires approved payment/contract/deposit/cancellation policy, selected booking storage and atomic staff/equipment/venue/setup/teardown/travel/timezone conflict checks. Only genuinely confirmed bookings may reserve resources or appear on HQ Calendar.

M0/0003/WORK HOLD. Contact and financial execution OFF, invoice SDK sender absent/OFF. Rewards v13 protected, Levels deferred. Existing dirty worktrees and validated source candidates preserved.
