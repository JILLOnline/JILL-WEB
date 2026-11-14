# Sanitized M0 reconciliation checkpoint — November 14, 2026

This is a reconstructed durable copy of the prior reconciliation findings from the conversation plus repeatable local Git evidence. The earlier `/tmp/jill-m0-20261114` directory was absent at the start of this cycle. Its original 31 logs, checksums, archive and full report could not be recovered. They are NOT included or represented as retained originals. Fresh logs in this directory belong to the current cycle only. Provider outcomes below are historical observations from the prior turn, not new authenticated reads.

Authority: [#152](https://github.com/JILLOnline/JILL-WEB/issues/152), [#203](https://github.com/JILLOnline/JILL-WEB/issues/203), [return handoff](https://github.com/JILLOnline/JILL-WEB/issues/203#issuecomment-6880602552), local AGENTS.md and Copilot instructions.

## Preserved source truth

Primary checkout `/workspaces/JILL-WEB`: branch `jill/copilot-hq-myjill-handoff-20261111`, HEAD `a29bd559dfc5b1df177da64e297cc6f3a338f230`; origin `https://github.com/JILLOnline/JILL-WEB`. Dirty Requests edit and untracked Wrangler cache remain untouched. That edit removes the executable editorHost prop and puts the former call in a comment; it must not be promoted through source-regex false positives.

Candidate `/workspaces/jill-work-release-candidate`: branch `jill/work-deployment-candidate-20261112`, HEAD `d98ecef49696a249757fca8fcba37b3c59df6e0b`. Its dirty staging-helper fallback changes remain untouched and excluded from this cycle. The reference commit/branch has not moved.

Documented pre-Copilot source boundary: #190 head `e344a32f4b56d4d69a775245b1535db4f1521ff9`. Four subsequent handoff commits: b28fcaf1 (instructions), 269c38d8 (plan), d3a33bae (Catalog/Requests navigation), a29bd559 (Home aggregate + static previews). Git author fields do not prove which AI authored each commit.

Candidate combines #205 884a8b9b, #206 56d748ac, #207 adaa3ebc, #209 e7bbfa5d and #210 3b09c364. Selected #209 is byte-for-byte retained: 12px labels, 40px desktop minimum, 44px mobile/coarse, nowrap and focus. Closed/unmerged #208 f73195f1 is not an ancestor and its alternative is excluded. #204 89d21040 contains planning documents only and is separate from candidate source. Prior GitHub reads found #188–191, #204–207, #209–210 draft/unmerged; candidate commit lookup returned 422/no commit found. No fresh remote query in this cycle; do not infer current remote state from that history.

Nine candidate changes relative to #191:

- scripts/test-work-hq-inbox-ui.mjs — #205 portal + #207 UTC + #209 visual guards combined.
- scripts/test-work-hq-row-disclosure.mjs — #205 executable portal contract.
- scripts/test-work-hq-shopify-catalog-browser.mjs and services/jill-order-desk/app-home/app/routes/app.catalog.tsx — #206 unknown stock wording.
- services/jill-order-desk/inbox-display.mjs — #207 ISO/UTC dates.
- services/jill-order-desk/app-home/app/styles/request-actions.css — selected #209.
- scripts/test-work-hq-navigation-recovery.mjs, services/jill-order-desk/app-home/app/routes/app.index.tsx, and app/styles/hq-home.css — #210 freshness disclosure.

Full reconstructed local history/diffs and worktree inventory are saved beside this file. Four stale registered /tmp worktrees are not pruned; additional workspaces/dirty competing consolidation files remain untouched. This cycle's new isolated worktree is separate.

## Prior evidence limits

Prior source run: HQ typecheck/build passed. Account presentation/session/read/ownership and focused Requests/Home/Catalog source checks passed. Normal Home navigation regression failed as its Nov 13 fixture aged past; a Nov 12 diagnostic clock passed. The 0003 migration-directory guard failed because source-only 0004/0005 were present. The root Theme guard initially lacked postcss, then passed with existing nested dependencies. Original stdout is lost; use current-cycle logs for reproducible results.

Prior runtime collector: public health/clock unverified. Owner metadata inspection: HOLD `metadata_read_incomplete`. Recovery inspector: stopped at source/Wrangler integrity. No fresh installed Worker/app/extension identity, scope/staff grant, binding/flag inventory, D1 ledger/bookmark capability, budget, rollback or release receipt was certified. No new provider calls this cycle. Configured identities are source information, not installed proof.

36 stored static screenshots remain at `docs/evidence/jill-hq-myjill-synthetic-visuals/`. Their manifest says HQ routes/Admin chrome and My JILL Preact/native components were not mounted. Previously opened samples showed small inner scroll panels, clipping and overlapping mobile navigation. Those were fixture-evidence defects, not demonstrated deployed product defects.

## Milestone status carried forward

| Milestone | Status / unresolved exit |
|---|---|
| M0 #193 | IN PROGRESS/BLOCKED: local reconciliation exists; runtime identity, reliable visuals and migration boundary remain unresolved |
| M1 #194 | SOURCE with historical PARTIAL WORK shell/detail/Catalog/Settings; new source-component inspection in this cycle, signed WORK acceptance absent |
| M2 #195 | SOURCE: eight routes, ninth Contact Requests absent/OFF; real Customer A/B/guest acceptance absent |
| M3 #196 | HOLD: canonical two-way messaging and distinct Contact intake/ownership not WORK-certified |
| M4 #197 | SOURCE/HOLD: Quote Studio exists; actual Save/Reload/CAS, frozen proposal/customer decision acceptance absent |
| M5 #198 | HOLD: native paid-order/invoice/refund journey not certified; existing Rewards v13 preserved, new policy separately gated |
| M6 #192 | PLANNED/HOLD: Jacksonville/Ocala scope; confirmed-only calendar and atomic resource/travel checks not inferred from roadmap |
| M7 #199 | Historical PARTIAL WORK reads; current permissions/CRUD/media/costs unverified or held |
| M8 #200 | HOLD: installed identity + signed Owner/A/B/guest joined journey absent |
| M9 #201 | PLANNED: storefront finishing deferred; protected storefront unchanged |
| M10 #202 | HOLD: prior acceptance + exact provider/rollback snapshots + separate release authorization required |

No WORK acceptance, percentage completion or release permission follows from synthetic tests. No LIVE/KEEP, Rewards, customer messages, financial actions, deployment, migration or extension publication performed.
