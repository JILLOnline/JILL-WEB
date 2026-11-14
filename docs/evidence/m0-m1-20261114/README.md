# M0/M1 evidence index — November 14, 2026

**M0 IN PROGRESS / runtime HOLD. M1 SOURCE inspection begun; no WORK acceptance.**

Isolated branch `jill/m0-home-clock-20261114`, worktree `/workspaces/JILL-WEB/.worktrees/m0-home-clock`, immutable parent `d98ecef49696a249757fca8fcba37b3c59df6e0b`.

Test-only commit: **f18c5ce3b42ed1315713bbb1b3fba888a026f9f7**. Its only changed file is `scripts/test-work-hq-navigation-recovery.mjs` (27 insertions, 2 deletions). Production date logic, runtime global Date, source routes/CSS, migration guards/SQL, Shopify identities and Rewards untouched. This evidence is added separately from the test-only commit.

## Task 1: deterministic date test

Production `work-hq-home-priorities.mjs` uses `new Date().toISOString().slice(0,10)` for implicit UTC day, and preserves explicit date parsing for its three-day window. Original fixed Nov 13 fixture aged past on Nov 14. Unmodified baseline reproduced FAIL in logs/home-original-baseline.log.

The test's esbuild-only Date binding supplies Nov 12 noon inside its synthetic in-memory Home loader bundle. Native parsing of explicit values is preserved. No global monkeypatch, production injection, changed fixture date or weakened original assertion. Extra cases cover positive/negative ISO offsets, Nov 13→14 UTC midnight and 2040; process global Date identity is asserted unchanged.

Fresh checks (commands, environment, exit and elapsed time in tests.json):

| Group | Result |
|---|---|
| Home navigation regression TZ=UTC, America/New_York, Pacific/Kiritimati, America/Los_Angeles | PASS each; original aggregate/privacy/deferred-feed/denied/outage assertions retained |
| Home priorities / request auth stages / inbox UI / row disclosure | PASS each |
| Account hub architecture / My JILL presentation | PASS each |
| Theme Core / Theme settings / Custom Order contract / ingress guards | PASS each |
| HQ typecheck / production build | PASS; 10.75s / 12.24s; build warnings retained |
| Source diff whitespace check | PASS |
| 0003 readiness / release offline guards | FAIL as preserved; actual migration source drift |
| 0003 recovery offline policy | PASS; not remote recovery proof |
| Contact customer-reply SQLite test | BLOCKED missing shared/customer-contact-thread.mjs; no speculative repair |

No blanket full-suite or new CI claim. Existing HQ dependencies were copied locally, not reinstalled from a root lockfile. Node v24.22.2/npm 11.19.1. Logs preserve stdout/stderr from this cycle as lossless JSON strings, avoiding changes to captured whitespace. Decode each stdout_stderr field to recover the original output.

## Task 2: migration guard preserved

Read [MIGRATION_REVIEW.md](MIGRATION_REVIEW.md). Real 0004/0005 executable SQL in the configured migrations directory conflicts with the 0003 runner's exact directory-wide apply boundary. Do not change expected file count, delete SQL or invoke the runner. A separate migration-source isolation review must respect actual provider history before moving/staging files. No D1 read/write, restore, migration or release performed here.

## Task 3: actual component inspection

Read [VISUAL_REVIEW.md](VISUAL_REVIEW.md); measurements in [visual-results.json](visual-results.json); 38 full-page PNGs in screenshots/. Actual source components, synthetic data, no Shopify SDK auth/native rendering. Zero external/write requests and browser errors. Selected #209 preserved byte-for-byte.

Representative captures:

- [390 collapsed](screenshots/requests-390-collapsed.png), [message](screenshots/requests-390-message.png), [status](screenshots/requests-390-status.png).
- [768 collapsed](screenshots/requests-768-collapsed.png), [message](screenshots/requests-768-message.png), [status](screenshots/requests-768-status.png).
- [1440 expanded](screenshots/requests-1440-expanded.png).
- [768 touch status](screenshots/requests-768-coarse-status.png).

P1: editor-open actions overlap Stage by 48.2px at 768. Next M1 proposal is one existing-rule shrink/wrap correction in inbox.css, not a #209 button redesign. No correction applied during inspection.

## Durable checkpoint / reproducibility

[RECONCILIATION_CHECKPOINT.md](RECONCILIATION_CHECKPOINT.md) reconstructs the prior report and M0–M10 status. Earlier /tmp artifacts were already absent; original logs cannot be recovered. Their results are marked historical, not retained evidence. Current checkpoint, raw logs, worktree snapshots, source integrity and screenshots are stored here outside /tmp and committed in the isolated branch.

- source-integrity.json: candidate/test commit and exact preserved source SHA-256 values.
- tests.json: command/exit index, raw outputs in logs/.
- snapshots/*.json: reconstructed source/worktree/diff output (JSON-escaped to preserve exact content without whitespace noise).
- SHA256SUMS.json: evidence hashes (excludes itself).
- inspect-requests.mjs + requests-entry.jsx: reproducible actual-component runner, not a production UI/harness route.

Browser tooling was installed only under ignored `node_modules/.jill-visual-tools` (Playwright and Chromium 159 plus locally extracted shared libraries); no system package installation/product dependency change. Initial sandbox network/listen and missing-library failures are setup failures, not product failures. Successful final output is logs/visual-inspection-durable-tooling.log. To reproduce from this worktree with that local tooling:

```sh
LD_LIBRARY_PATH="$PWD/node_modules/.jill-visual-tools/libs/root/usr/lib/x86_64-linux-gnu" PLAYWRIGHT_BROWSERS_PATH="$PWD/node_modules/.jill-visual-tools/browsers" node docs/evidence/m0-m1-20261114/inspect-requests.mjs
```

No provider reads this cycle; previous runtime metadata HOLD remains unresolved. Exact installed source/version/permissions/bindings/flags/rollback/budget, signed Owner/Customer A/B/guest and native Shopify rendering are still absent. M0 is not complete. M2–M10 have no new runtime acceptance. No merge, push, deploy, extension publication, feature activation, migration/restore, financial/customer-message/Rewards write or LIVE/KEEP operation.
