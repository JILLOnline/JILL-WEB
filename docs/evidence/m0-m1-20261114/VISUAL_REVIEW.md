# M1 actual Requests source inspection — November 14, 2026

**SOURCE ONLY. Not authenticated WORK acceptance.** Actual `app.tsx` shell, `app.requests.tsx`, `WorkRequestQuickActions.tsx`, `WorkOrderDetailsContent` and canonical CSS mounted in Chromium 159.0.8154.6. React Router memory loaders supply a fictional record; actual hooks, disclosures, portal placement and disabled editors execute. Shopify SDK AppProvider is replaced by a transparent test wrapper; server auth/provider adapters are not mounted. Host custom elements have display:block; Shopify Admin chrome and native Polaris shadow rendering are absent. No auth bypass or readiness claim. No command handlers/providers are connected.

`inspect-requests.mjs` and `requests-entry.jsx` are evidence tooling, not a product route, second UI owner or business implementation. The router's actions throw, the server serves static loopback GETs only, and the browser blocks external/non-GET requests. `controlsEnabled:false` is synthetic data, never a feature flag change.

## Results

38 PNGs, 23 cases: 390/768/1440 with fine pointer; 390/768 with coarse touch; plus denied, disconnected, unavailable, empty, detail-loading and detail-error at each viewport. Raw measurements in visual-results.json. Six navigation sections preserved.

- Native row reached by Tab; Enter opens and Space closes disclosure. Focus-visible true, solid 3px outline at every measured viewport.
- Both Message customer and Update status editors open/close from keyboard and point to the actual portal slot via aria-controls. Coarse-touch taps toggle row and both editors at 390/768.
- Message textarea/Send and all status fields/Save remain disabled. No message, status, search or archive write executed.
- Direct action labels 12px/nowrap, no text clipping. Heights: 44px at 390 and coarse-pointer 768; 40px at fine-pointer 768/1440.
- All recorded document widths equal viewport widths in collapsed, expanded, message, status and negative/empty/loading states. This does not exclude element overlap; see P1 below.
- Denied/disconnected/unavailable render no cards. Loading and unavailable detail text are asserted. Zero external requests, non-GET requests or browser page errors.
- All Requests source files and #209 CSS remain byte-for-byte equal to d98; source-integrity.json records hashes. No product visual correction applied.

## Prioritized observed defects

| Priority | Observation / exact evidence | Canonical owner / proposed disposition |
|---|---|---|
| P1 | At 768, opening either editor expands the direct-action group leftward into Stage. Measured rectangle intersection: 48.203125px wide × 19.1875px high, both fine/coarse pointers. Collapsed state stacks actions without this overlap. See screenshots/requests-768-message.png, requests-768-status.png, requests-768-coarse-status.png. Document-overflow checks alone miss this. | inbox.css existing editor-open `.jill-actions--direct` rule around line 639 sets `flex:none;width:auto`, preventing the action group shrinking/wrapping within its allocated track. Smallest next proposal: remove that flex:none exception or restore shrinkability in that existing rule, then prove no Stage/action intersection. Keep request-actions.css (#209) unchanged. Do not add an override stylesheet. |
| P2 | End chevron is 32px wide; mobile/coarse height 44px but fine-pointer tablet/desktop height 38px. Primary row still provides a much larger alternative disclosure target. | inbox.css existing `.jill-inbox__row-end`; separately review 44×44 touch affordance without narrowing action space or changing selected button styling. Not a claim of WCAG failure solely from this measurement. |
| P2 | Disabled status select/textareas/Save are 40px high even on phone/coarse, while direct buttons reach 44px. Phone disabled message placeholder wraps/clips inside the one-line field. Current write gate is truthful, so these are later active-editor touch/readability issues, not enabled-operation failures. | inbox.css editor sizing; evaluate after P1, preserve existing disabled/command boundaries. |

The full request detail is not visually certified here: this fixture exercises the inbox summary detail with a synthetic planning/customer record, not every P1/P2 item/personalization case. Enabled command feedback, actual signed staff/Owner authorization, screen-reader behavior, other browsers, EN/ES, authenticated iframe sizing and real performance remain open.

## Comparison with static evidence

Existing `docs/evidence/jill-hq-myjill-synthetic-visuals/hq-requests-{390,768,1440}.png` contains static markup, not these components. Reviewed 768 static PNG shows a small inner scroll panel occupying only part of the canvas; old 390 sample has overlapping nav. New actual source captures show full-width content and wrapping six-tab navigation without that fixture clipping. Different fixtures/capture modes mean this is a fidelity comparison, not a before/after product fix. Static screenshots could not exercise or reveal the real portal-open Stage overlap. Reuse their fictional scenario intent; do not replicate their HTML as product behavior.

## Next M1 proposal (not applied)

One scoped existing-rule change in `services/jill-order-desk/app-home/app/styles/inbox.css` to let editor-open direct actions shrink/wrap inside the allocated Actions track. Preserve the exact #209 request-actions.css bytes, 12px labels, 40/44px targets, focus and nowrap. Before/after at 390/768/1440 and 390/768 coarse, both editors, explicit Stage/action nonintersection, no clipping/overflow, keyboard/portal/disabled checks; rerun row/inbox guards and HQ typecheck/build. First read/reconcile canonical ownership and visual contracts for that CSS implementation. No auth/flags/command code or redesign. Signed WORK acceptance remains a separate gate.
