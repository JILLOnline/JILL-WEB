# M1 Requests editor-open layout correction — November 14, 2026

**SOURCE verified. M0 stays IN PROGRESS. WORK stays HOLD.** Master feature authority [#152](https://github.com/JILLOnline/JILL-WEB/issues/152); M1 tracker [#194](https://github.com/JILLOnline/JILL-WEB/issues/194); dashboard [#203](https://github.com/JILLOnline/JILL-WEB/issues/203). No acceptance checkbox is completed by this source evidence.

Branch: `jill/m1-requests-layout-20261114`. Worktree: `/workspaces/JILL-WEB/.worktrees/m1-requests-layout`.

Baseline: `c3c01ff0ec80d99a8348f58b0df173807032d4bd`, which includes reconciled immutable candidate `d98ecef49696a249757fca8fcba37b3c59df6e0b`, the deterministic Home test and committed M0/M1 evidence. No merge/cherry-pick/rebase/reset. The candidate and old M0 evidence/branch remain unchanged; pre-existing dirty worktree diffs remain byte-identical.

Source commit: **36803270093463b2540867311bda15c9066f4a51**.

## Exact implementation changes

1. `services/jill-order-desk/app-home/app/styles/inbox.css:640`: existing editor-open `.jill-actions--direct` rule changes **`flex:none` to `flex:1 1 auto`**; `width:auto` retained. One property, no new selector/duplicate rule/breakpoint/token/override.
2. `scripts/test-work-hq-requests-layout.mjs`: actual-component Chromium geometry regression. Reuses the exact existing `docs/evidence/m0-m1-20261114/requests-entry.jsx` fixture, mounting real shell/Requests/details/portal components. Historical evidence runner/fixtures are not modified. The new script is the active regression owner; old runner remains a historical artifact.

Other additions in the separate evidence commit are entirely under this directory; CHANGED_FILES.json enumerates every artifact. There are no other product changes. `source-integrity.json` records preserved file hashes, including exact #209 CSS equality, all 0003 guards/migration SQL, route/handler/portal source and prior evidence.

## Root cause confirmed before editing

The <=1160px table has six grid tracks; at viewport 768 they resolve to approximately **139.328, 92.891, 92.891, 92.875, 215, 32px**, separated by 9px gaps. Needed/submitted are hidden and the Actions cell is track 5; <=760px uses the existing mobile rows.

The two selected #209 buttons are 148.719px and 117.484px plus a 6px gap: **272.203px** combined. The closed action group has `min-width:0` and `flex:1 1 auto`, fitting the 215px track and wrapping buttons. Opening a portal activates the more specific inbox.css rule `flex:none` (computed **0 0 auto**) with `width:auto`. This disables shrinking and keeps max-content width. The Actions cell right-aligns the group, so 57.203px extends left; after the 9px column gap, the Message button covers **48.203125 × 19.1875px** of Stage.

Baseline geometry test failed with exactly four Stage/button intersections: Message and Status editors, fine/coarse pointers at 768. `before-run.json` preserves exit 1 and the assertion details. This is element geometry, not a declaration matcher. `before/visual-results.json` includes actual track/group/cell/button rectangles and computed flex/min-width.

Restoring ordinary shrink/grow behavior keeps the group in the allocated track and uses existing wrapping. After: group=cell=215px at 768, every Stage/button intersection area=0. Both editor-open and closed layouts use the same column sizing. At 1440 the group also respects its 268.469px cell. No artificial clipping or hidden text is used.

## Actual-component acceptance

Identical fictional record, shell, fonts/host assumptions, 1200px viewport height and Chromium **159.0.8154.6** before/after. Each run covers **23 cases and 38 PNGs**: 390/768/1440 fine pointer, 390/768 coarse touch; denied/disconnected/unavailable/empty/detail-loading/detail-error at each requested viewport.

| Requirement | Result |
|---|---|
| Geometry regression | Before FAIL (4 overlaps); after PASS (0 violations), same assertions for both labels |
| Stage vs actual action button rectangles | Zero intersection area after correction in collapsed/expanded/message/status states |
| Horizontal document overflow / action label clipping | None in measured states |
| Selected #209 appearance | 12px/nowrap labels; direct buttons >=40px fine desktop/tablet, >=44px phone/coarse; preserved CSS byte-for-byte |
| Keyboard | Tab reaches row → Message → Status; Enter/Space toggle accordion; both portal editors open/close correctly |
| Focus | Native row, Message and Status retain visible solid outlines |
| Touch | Phone/tablet row and both action buttons toggle via actual touch taps |
| Gates | Message textarea/Send and all status fields/Save disabled; unavailable/denied/disconnected show no cards |
| Portal | Editor mounts in existing aria-controls target, not inside row trigger; disappears on close |
| Network / safety | Zero external requests, non-GET requests and browser errors |
| Closed appearance | All five collapsed before/after PNG pairs are **byte-identical** |

This is synthetic SOURCE browser proof, not Shopify authentication or native Admin/Polaris acceptance. SDK AppProvider is a transparent fixture wrapper, server/auth/provider adapters are omitted; custom elements use the same display:block host assumptions as the prior report. No flags/permissions/command handlers are activated. Browser actions are trapped; no messages/status writes occur. No new auth/runtime/service/extension dependency is introduced.

## Before/after screenshots

| View | Before | After |
|---|---|---|
| 768 Status | [before](before/screenshots/requests-768-status.png) | [after](after/screenshots/requests-768-status.png) |
| 768 Message | [before](before/screenshots/requests-768-message.png) | [after](after/screenshots/requests-768-message.png) |
| 768 coarse Status | [before](before/screenshots/requests-768-coarse-status.png) | [after](after/screenshots/requests-768-coarse-status.png) |
| 390 Message | [before](before/screenshots/requests-390-message.png) | [after](after/screenshots/requests-390-message.png) |
| 1440 Status | [before](before/screenshots/requests-1440-status.png) | [after](after/screenshots/requests-1440-status.png) |

All requested widths/state pairs are in before/screenshots and after/screenshots. `comparison.json` records byte-identical collapsed captures and group widths. No image manipulation/resizing was used for comparisons.

## Regressions and blockers

`tests.json` indexes exact commands, exit codes, elapsed times and stdout/stderr JSON logs. **24 commands: 22 passed, 2 known 0003 guard failures**. Browser before/after runs are separate.

PASS: Requests inbox UI, row disclosure, Home priorities, deterministic Home navigation, request auth stages, merchant inbox, message inboxes, merchant auth, ownership/account-session/account-read, account hub architecture, My JILL presentation, Theme Core/settings, Custom Order contract/ingress, Catalog browser, offline 0003 recovery policy, HQ typecheck, HQ production build and diff whitespace check.

Known separate blocker: `test-work-hq-inbox-0003-readiness.mjs` rejects additional 0004/0005 files and `test-work-hq-inbox-0003-release.mjs` rejects `work_0003_migration_source_drift`. They remain unchanged and failed; no broad green-suite claim. See the preserved [migration review](../m0-m1-20261114/MIGRATION_REVIEW.md). The missing Contact source module is untouched and not retested or repaired in this patch.

No current installed WORK metadata, staff scopes, D1 ledger/bookmark, flags, rollback/budget, signed Owner/Customer A/B/guest or real iframe/browser acceptance was newly verified. No CI result claimed. No merge, push, upload/deploy, extension publication, feature enablement, migration/restore/D1 write, customer/financial/Rewards operation or LIVE/KEEP action.

## Remaining defects / next M1 recommendation

The prior **32px-wide end-chevron touch target** remains (44px high on phone/coarse). The large row is an alternative disclosure control; this measurement alone is not a WCAG failure claim. Next small M1 proposal: improve that existing end-chevron target to the agreed touch size while preserving column/action spacing, then add geometry checks for chevron/action intersection and retest the same keyboard/touch matrix. Do not bundle it into this single-defect patch.

Disabled editor fields/Save remain 40px high, and the disabled phone message placeholder can clip inside its one-line field. These pre-existing issues remain lower-priority, separate work; no enabled writer is implied. No other surface is redesigned.

## Reproduce

From this isolated worktree, using existing local Playwright tooling and libraries (reused read-only from the M0 worktree; no installation or modification of old artifacts):

```sh
LD_LIBRARY_PATH="$PWD/node_modules/.jill-visual-tools/libs/root/usr/lib/x86_64-linux-gnu" PLAYWRIGHT_BROWSERS_PATH="$PWD/node_modules/.jill-visual-tools/browsers" node scripts/test-work-hq-requests-layout.mjs after
```

This local browser runner needs loopback-listening/browser permission. Both `before` and `after` are output labels only; neither disables any assertion. Reproduce the before failure on the parent CSS in a separate checkout, not by modifying a dirty worktree. Logs and PNGs persist outside /tmp and are committed in the isolated source lane. SHA256SUMS.json covers every evidence artifact except itself. The earlier M0 index is immutable; this is the new linked evidence index.

## Milestone publication status

Local milestone status/evidence is updated here. Automatic approval review **rejected** the attempted detailed GitHub #194 status comment as unapproved export of local source/evidence metadata. No comment was posted; #203 publication was not attempted afterward. No alternate route was used. `tracker-publication.json` records the blocker. `TRACKER_UPDATE.md` contains the exact concise SOURCE-only text proposed for #194/#203, pending explicit publication approval. This is an evidence update proposal, not another milestone authority or release request.
