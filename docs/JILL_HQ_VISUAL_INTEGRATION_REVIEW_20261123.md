# JILL HQ WORK visual integration and readiness

November 23, 2026

**Visual acceptance: No.** The core revised views are ready for Owner review in a test candidate. The exact candidate still needs embedded Shopify WORK review, and the locked Messages reference includes unread and attachment controls that require additional capabilities.

**Functional readiness: No.** Authenticated WORK commissioning, two-way delivery and ownership acceptance, durable quote acceptance, and the approved Shopify commerce sequence are still release gates.

## Source and runtime baseline

- [PR #210](https://github.com/JILLOnline/JILL-WEB/pull/210), head `3b09c364758314f2ad0a71ea2f984ce0c3099949`, is the stacked base. It descends from the merchant app's `jill/rewards-work` branch and includes the HQ/My JILL source handoff and the Requests regression baseline from [PR #205](https://github.com/JILLOnline/JILL-WEB/pull/205).
- `ACCOUNT` at `3546a84` contains the storefront estimate changes. The embedded HQ source lives on the HQ stack. The visual work is isolated on `jill/hq-final-visual-integration`. The presentation-only fixes from [#206](https://github.com/JILLOnline/JILL-WEB/pull/206), [#207](https://github.com/JILLOnline/JILL-WEB/pull/207), and [#208](https://github.com/JILLOnline/JILL-WEB/pull/208) are incorporated by matching their reviewed changes. [#209](https://github.com/JILLOnline/JILL-WEB/pull/209) remains a parallel button variant.
- The M0–M10 register is tracked in [#204](https://github.com/JILLOnline/JILL-WEB/pull/204). GitHub and the fetched refs did not resolve the historical M6 `a41585cb` or `f4ec733e` checkpoints. Their reported seven-day claim pass is historical evidence only. The confirmed-only calendar rule and booking, provider, autopay, WORK commissioning and migration 0003 holds still apply.
- Read-only Shopify Admin confirmed that JILL HQ — WORK is installed and embedded on the intended WORK store. Shopify Admin redirected the browser to sign-in. Wrangler has no authenticated Cloudflare session in this workspace, so the running Worker version and bindings could not be attested. The older authenticated observations below are from [the October 24 Owner review](WORK_HQ_OWNER_VISUAL_QA_20261024.md). This run supplies source and local fixture evidence. The WORK Google QA sheet metadata confirms a test data source exists. It does not establish the signed feed or its freshness.

## HQ areas

| Area | Status for this candidate | Evidence and remaining work |
| --- | --- | --- |
| Shell and Home | Implemented and locally tested | Six routes, shared dark plum/gold navigation, Owner-only linked work queue and counts, independent workflow and date urgency, collapsible new and upcoming sections, and explicit source freshness. The single bell uses verified request submissions and requested dates. Read state is scoped to the mounted session. Durable read state and aggregate message, quote-response and failure events need a server contract. |
| Requests and Request Detail | Implemented and locally tested | The Requests accordion and direct actions link to the existing exact detail and Archive. Request Detail uses shared status colors, direct Messages and Catalog links, and a dated source-activity list. Prior Owner review saw exact detail. The current candidate still needs embedded acceptance and provider write/readback on designated WORK records. |
| Messages | Partially implemented | Desktop reference-backed layout, real selected-thread reconciliation and context, local ID/status and selected conversation text search, explicit Owner-gated request detail search for customer names and items, date/status sorting and mobile navigation. The authorized list has no broad message previews, customer/category index or unread receipts. Earlier WORK review showed the verified selector with history gated. Local tests cover pending, failure, operation-specific acknowledgments, replay after a lost receipt, and readback when the request and thread revisions arrive out of order. |
| Media | Disabled or blocked | Signed detail can report unresolved references. The WORK stack does not provide an authorized message attachment or preview/download capability for the redesigned UI. No generic asset link is accepted as a private request file. |
| Contact Us | Partially implemented | Preserved protected list and detail routes and native Contact Us behavior. Historical WORK displayed the disconnected state. Signed ticketing, ownership, and two-way acceptance remain gated. |
| Shopify Catalog | Implemented and locally tested | Products, variants, collections, inventory and locations remain read-only. Historical WORK read evidence exists. The quantity label keeps untracked stock visibly unknown. |
| Settings | Implemented and locally tested | Preserved the existing access and capability views. Historical Owner read evidence exists. Recheck current roles and capability display in the candidate. |
| My JILL and Events | Partially implemented | Source handoff and signed ownership/message logic exist. This change does not establish current Customer A/B or guest acceptance, calendar append proof, or rewards migration acceptance. |

## Quote workflow audit

| Milestone | Actual state |
| --- | --- |
| Calculate internal worksheet amounts | Existing worksheet and validation render locally. Shopify remains the source for authoritative native order totals. |
| Save internal draft | Owner-gated source path exists. Synthetic HTTP and local D1 tests confirm acknowledgement, authorization, versioned edits and idempotent retries. Current authenticated WORK save is unverified. |
| Leave and reopen | Synthetic save and verified reload recover the draft. Local D1 also rejects tampered, stale or unrelated draft versions. WORK Save → leave → reopen needs a designated QA request and current deployment proof. |
| Edit and save again | Existing validation, revision and stale-recovery guards are wired. Run the two-save sequence against the same controlled WORK request and check the newest revision after reload. |
| Merchant approval | Review and preflight source exist. A durable merchant release approval and its current WORK acceptance are outstanding. |
| Publish or send customer-facing quote | Disabled or blocked. The worksheet is internal. Customer delivery and signed acceptance of the exact revision remain separate steps. |
| Create and link one Shopify Draft Order | Disabled or blocked. Source handoff tests validate conservative input mapping. Creation, authoritative Shopify linkage, invoice, payment and progression to production require separate authorization and readback. |

## Verification

Type checking, the isolated WORK canary build, source regression tests and browser fixture checks at 1440, 1024, 768, and 390 px passed. The compiled Worker passed local Shopify SDK navigation, foreign-host and unauthorized read checks, and quote/media-off checks in workerd. The local D1 quote suite passed 69 draft, 42 Owner-save and 40 reload cases, plus the isolated agreement scenario.

The browser rendered the actual React routes with synthetic loader and command data. It exercised navigation, dashboard filters, collapsible sections, accordion disclosure, scoped request search, notification read state, mobile focus, and reply recovery. Request Detail and the Quote Worksheet were also tested at all four widths. Desktop shows the estimate summary and draft controls beside pricing. Narrower layouts put them right after pricing, before the readiness checklist. The fixture verifies the calculated total after a discount, retains typed prices when the worksheet closes and reopens by keyboard, and confirms Save Draft and Reload stay disabled in read-only mode.

The reproducible fixture runs via `scripts/test-work-hq-browser-acceptance.mjs` with `JILL_HQ_BROWSER_TOOLS` set to the isolated directory containing Playwright Core and `JILL_HQ_CHROMIUM` set to the Chromium executable. File previews and provider delivery were unavailable for browser verification. The screenshot set uses synthetic data only.

Successful HQ candidate checks on the JILL-WEB draft branch publish a GitHub Actions artifact named `jill-hq-work-<commit>` for seven days. It contains the compiled Worker and client assets, the Git commit and tree, and SHA-256 checksums. CI dry-runs Wrangler from the unpacked archive. The archived manifest uses the canary build defaults, including OAuth and Owner bootstrap off. Before staging, derive deployment settings from the current authenticated WORK allocation and confirm the existing bindings and rollback version. The older October release profiles reference earlier allocations.

The synthetic browser fixture now covers the Owner draft flow with persistence enabled. It saves a revised estimate, rejects an older readback without overwriting inputs or releasing the save hold, restores the matching revision after an explicit reload, and verifies a second save after leaving and reopening the request.

## Remaining launch sequence

1. **Visual acceptance.** Review the draft PR and use an approved isolated WORK candidate to check the exact embedded views and Shopify navigation. Validate Owner and denied-session behavior. Confirm the locked reference fidelity with the capabilities actually enabled.
2. **Core WORK acceptance.** Commission the permitted canonical feeds and test exact request detail, safe status changes, Owner/Customer A/Customer B/guest isolation, and two-way conversation readback on designated QA records. Keep commissioning and migration 0003 subject to their existing release decisions.
3. **Release-gated functional work.** Add an authorized aggregate message/read model and ownership-scoped media for the remaining locked UI. Prove the durable quote two-save cycle and exact approval before publishing. Certify one idempotent Shopify Draft Order and linkage, then Shopify-confirmed invoice, payment, production and fulfillment.
4. **Cross-surface launch.** Prove confirmed-only calendar effects, existing Rewards isolation and rollback against exact WORK versions. Merchants must approve separate release steps for any production change.

Optional polish after embedded review includes denser copy, more folder previews where supported, and small spacing refinements. The views can be reviewed now with the current data limits.
