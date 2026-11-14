# Isolated default-OFF Contact composition — SOURCE

Parent: c04fab1c49f6deb09d29281e8e16c1d539ca05a7. Branch: jill/m3-contact-composition-20261114.

Restored ContactRequests.jsx, ContactThread.jsx and ContactConversationV2.jsx unchanged from the pinned historical lane (provenance.json). They are compatible with the recovered list/thread/claim/draft modules: no import/export/interface rewrite was needed.

New contact/ContactComposition.jsx owns only the in-memory draft container and strict default-OFF list/thread/reply props. Its screen key changes across OFF transitions so already loaded content is discarded immediately. All access still goes through existing token transports and backend exact-owner authorization. The original eight-route hub, platform manifests, shared modules, backend, Rewards v13, SQL and migration guards are unchanged. No ninth route, activation or visual redesign.

First-run functional integration PASS: scripts/test-myjill-contact-composition.mjs bundles and mounts the actual Preact screens using a test DOM. Only network/token boundaries are synthetic. Cases cover zero token/network calls for OFF and partial opt-ins; denied list without controls; independent thread gate; V1 public read; private-code claim refusal; V2 uncertain POST retaining text/op despite matching readback; same-op retry and exact ACK/readback before clearing; aborted list, suppressed late response and immediate OFF clearing. No browser/screenshots/provider calls. composition-test.json preserves the captured stdout; it was not rerun. The hub architecture guard also ran once and passed (hub-guard.json).

Prior helper/SQLite signed A/B, replay, privacy and receipt tests are reused from m3-contact-receipt-dependencies and m2-contact-read-closure evidence. No broad suites/builds repeated. Local-only ignored Preact 10.27.1/linkedom 0.18.12 tooling supports this test; application dependencies were not changed. Whitespace check passed.

Status: isolated screen source package and dependency closure complete; overall Contact feature not source-complete/WORK-accepted. Remaining source integration is verified-account principal invalidation/account-switch wiring and its pending-operation tests, before considering hub registration. Backend commissioning, installed signed A/B/guest acceptance and the 0003/0004/0005 migration boundary remain separate HOLD items. M0 stays IN PROGRESS; Rewards Levels deferred and v13 protected. No merge, push, release, migration, publishing or activation.

Next meaningful M3 task: bind and test the existing signed-account lifecycle with the isolated composition (A→B/signed-out, draft purge, stale callback denial), without adding a route. Keep Quote Studio/Events on their existing canonical authorities for M4/M6.
