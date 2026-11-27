# JILL-WEB current engineering state

**Checkpoint date:** 2026-11-27 UTC. The GitHub branch
`jill/work-engineering-continuity-review` is the operational checkpoint for
all lanes. Start with [AGENTS.md](../AGENTS.md). [Delivery Dashboard #203](https://github.com/JILLOnline/JILL-WEB/issues/203)
and its milestone issues own scope and acceptance criteria. The
[November 11 handoff](JILL_HQ_MYJILL_COPILOT_PLAN_20261111.md),
[October integration plan](WORK_UNIFIED_INTEGRATION_MILESTONES_20261023.md),
and [project context](PROJECT_CONTEXT.md) are dated context.

## Objectives and protected behavior

Finish the connected HQ and My JILL WORK experience, with signed request
ownership, revision-bound quotes, Shopify-native payment/order/fulfillment
truth, and confirmed-only Events Calendar. Certify before release, then
finish storefront review and repository housekeeping. Protect the existing
owner-accepted My JILL Messaging behavior and reported installed v9 layout,
Shopify extension identities, Rewards v13 balances and issued coupons,
Custom Order and Product Options behavior, and the existing production
backends. Existing Rewards v13 remains current while the forthcoming Rewards
integration is scoped. Level thresholds, benefits and redemption changes have
no new policy approval. Follow
[domain ownership](DOMAIN_OWNERSHIP.md), [QA certification](QA_CERTIFICATION.md),
and the [release policy](https://github.com/JILLOnline/JILL-WEB/blob/7e52c97381b3e217fa3e3efd77b086938e95bd6d/docs/architecture/RELEASE_POLICY.md).

## Owner scope and experience priority

The current Owner instructions set the sequence for upcoming Rewards work.
Complete individual and bulk
selection, editing, deletion, archiving and moving for requests and messages
before the upcoming Rewards integration. The
[management contract](https://github.com/JILLOnline/JILL-WEB/blob/0fa3e041a6e3403c60a02b52930848c9736f7320/docs/HQ_REQUEST_MESSAGE_MANAGEMENT_CONTRACT.md)
covers Requests, Contact requests, conversations and individual posts. The
full capability is **Planned**; existing individual commands and limited
archive behavior do not satisfy it. Recoverable Trash, folder scope and
customer-visible correction semantics are proposed details, not implemented
or newly approved retention policy.

Rewards is upcoming across HQ, My JILL and Shopify, after that management
prerequisite. HQ must administer offers, point giveaways, credits, deductions
and related program operations; the
[Owner's Rewards scope](https://chatgpt.com/space/page_15b6d661d1788191ae63863412c1ca76)
records that requirement. Preserve the current v13 wallet and issued coupons
until a separately reviewed implementation and release. Specific Levels and
redemption economics remain undefined here.

The Owner's experience direction is **“the app should feel like Shopify
thought of it, but better.”** The
[visual-system update](https://github.com/JILLOnline/JILL-WEB/blob/0fa3e041a6e3403c60a02b52930848c9736f7320/docs/JILL_HQ_VISUAL_SYSTEM.md)
defines familiar Shopify structure, consistent individual/bulk actions,
connected context, clear save/recovery results and responsive accessibility.
Preserve the reviewed Requests editor and accepted My JILL Messaging behavior.

The latest handoff's immediate source task, the
[Events lifecycle audit contract](https://github.com/JILLOnline/JILL-WEB/blob/0fa3e041a6e3403c60a02b52930848c9736f7320/docs/EVENT_BOOKING_LIFECYCLE_AUDIT_CONTRACT.md),
is now drafted and independently reviewed. Lifecycle writers and the new
management controls remain unimplemented; the documents define their next
source work and unresolved policies without activating runtime behavior.

## Source branch registry

These are GitHub branch heads verified on the checkpoint date. Artifact IDs
and rollback evidence appear in the environment registry. The continuity
branch's own checkpoint identity comes from its GitHub ref and commit
history.

| Lane | Branch | Verified remote SHA |
| --- | --- | --- |
| HQ | `jill/copilot-hq-myjill-handoff-20261111` | `a29bd559dfc5b1df177da64e297cc6f3a338f230` |
| HQ Requests editor review | `jill/work-hq-requests-editor-review` | `20b678269e6a77e000d5876f12cd6bf95bd362ed` |
| HQ Requests Archive/Restore milestone | `jill/work-hq-request-management-m1-20261127` | `c670f5bf492c2ec545a86431e5b919fe7352a20a` |
| My JILL review | `jill/myjill-customer-notifications-review` | `02112d178b2e1525286b472d619cfa3e5abe2a54` |
| Accounts release source | `jill/rewards-work` | `f8bfc72b64092a183bc88ce097947154c7bb0ad4` |
| Quote Studio integration | `jill/quote-lifecycle-recovery-20261127` | `66a479dfbd85de11c854ece2de28ccb6050f2c9d` |
| Commerce milestone | `jill/m1-m5-commerce-integration-20261115` | `8a9f4dcfe1abb916f5b9d54ca0b23efda11c9eed` |
| Events and Calendar | `jill/m6-seven-day-claim-integration-20261116` | `f4ec733e0dfdab5bb37f15df7b8935a2216105e9` |
| Catalog access milestone | `jill/m7-catalog-read-20261116` | `fd4b88fdfc5f17a682d007dd2254d5c28160a3dc` |
| Combined lifecycle and Catalog review | `jill/work-integrated-catalog-review` | `6588f1a8ad7f3592778e697f5ffcb7e1a8cce466` |
| Management and Events contract review | `jill/work-management-lifecycle-contract-review` | `0fa3e041a6e3403c60a02b52930848c9736f7320` |
| Theme Core | `jill/theme-core` | `b7556fd9723f40e2abfde03f9643b190cabc2d90` |
| ACCOUNT storefront theme | `ACCOUNT` | `7e52c97381b3e217fa3e3efd77b086938e95bd6d` |
| KEEP Rewards source baseline | `jill/rewards-keep` | `e6429652bba20a8ada48d1f833372ac0d0c70a74` |
| Default repository branch | `main` | `6837634057747dd5912822e8ff666989b2432aec` |

## Milestone evidence and next actions

Record evidence per scoped deliverable. **Planned** has an agreed scope.
**In progress** has active work. **Implemented locally** has inspectable
source. **Locally tested** has exact commands and results. **Remote checkpoint
verified** has an advertised branch SHA. **Integration tested** has a combined
fixture or environment result. **WORK preview verified** requires an actual
candidate preview, target identity and observed behavior. **Owner accepted**
requires named scope and recorded owner approval or direct owner confirmation.
**Released** requires a provider receipt/read-back that binds target and
artifact to source. These states are independent. A row covering several
features only attributes each state to the explicitly named scope.

| Milestone | Evidence states | Evidence and remaining gaps | Next executable action |
| --- | --- | --- | --- |
| M0 | Locally tested, Remote checkpoint verified | HQ includes [36 synthetic viewport captures](evidence/jill-hq-myjill-synthetic-visuals/manifest.json). The real Requests component passed the offline browser editor check at 1440px and 390px on the review branch. Runtime identity and migration-boundary acceptance remain open under [#193](https://github.com/JILLOnline/JILL-WEB/issues/193). | Record the exact candidate and authorized signed HQ runtime context before real browser acceptance. |
| M1 | Planned, Implemented locally, Locally tested, Remote checkpoint verified | [Requests Archive/Restore milestone `c670f5bf`](https://github.com/JILLOnline/JILL-WEB/commit/c670f5bf492c2ec545a86431e5b919fe7352a20a) preserves the reviewed full-width editor and adds independent row checkboxes, exact page-selection count, contextual Archive/Restore commands, independent management CAS, and durable per-item receipts through the existing archive authority. The focused backend fixture covers later-operation receipt recovery, stale conflict and honest bulk partial results. The mounted real Requests component passed selection, draft preservation, focus/Escape, bulk command payload and no-overflow checks at 390, 768 and 1440 px. This is source evidence only: migration `0011`, candidate composition, signed WORK behavior and runtime persistence remain unverified. Move/Trash/Edit, all-matching server selection, Contact and Messages remain Planned. | Review and compose the exact HQ candidate, certify/apply migration `0011` under its separate WORK approval, then verify Owner single/bulk Archive → reload → Restore → reload in a signed session. Keep working on the remaining management actions independently of that release gate. |
| M2 | Implemented locally, Locally tested, Remote checkpoint verified | The My JILL review commit passed mounted account recovery, extension bundles, canary guards and Rewards v13 checks. [Source reconciliation](https://github.com/JILLOnline/JILL-WEB/blob/02112d178b2e1525286b472d619cfa3e5abe2a54/docs/WORK_MYJILL_CUSTOMER_REPLY_ALERTS.md). | On the Owner's authenticated machine, run `npm run rewards:work:link`, verify active release and store installation, then run the approved signed preview. |
| M3 | Planned, Owner accepted, Locally tested, Remote checkpoint verified | Owner acceptance covers existing My JILL Messaging only. Candidate notification layout has mounted A/B/guest and exact navigation proof. [#212](https://github.com/JILLOnline/JILL-WEB/pull/212) covers source intake, [#213](https://github.com/JILLOnline/JILL-WEB/pull/213) the Google QA detail pin, and [#214](https://github.com/JILLOnline/JILL-WEB/pull/214) staff notifications. The [individual/bulk management contract](https://github.com/JILLOnline/JILL-WEB/blob/0fa3e041a6e3403c60a02b52930848c9736f7320/docs/HQ_REQUEST_MESSAGE_MANAGEMENT_CONTRACT.md) is Planned; content corrections, Trash/folders and bulk writers are absent. Contact and external dispatch remain gated. | Source: define the exact editable-field/customer-visibility semantics and extend existing single-item owners with independent metadata/content revision checks before bulk coordination. WORK: verify the existing reply alert and exact owned conversation entry after app linking. |
| M4 | Implemented locally, Locally tested, Remote checkpoint verified, Integration tested | Exact-operation HTTP/SQLite Save/Reload now passes with source/revision CAS and authoritative receipt recovery. Mounted cross-tab and UI guards passed. [Recovery evidence](https://github.com/JILLOnline/JILL-WEB/blob/66a479dfbd85de11c854ece2de28ccb6050f2c9d/docs/WORK_QUOTE_OPERATION_RECOVERY.md). | Review the source integration, then begin authenticated WORK Save/leave/reload when the exact candidate and runtime authorization are established. |
| M5 | Implemented locally, Locally tested, Remote checkpoint verified, Integration tested | Calculation, quote decisions, draft intent, native Order and invoice fixtures passed. [Commerce closure evidence](https://github.com/JILLOnline/JILL-WEB/blob/8a9f4dcfe1abb916f5b9d54ca0b23efda11c9eed/docs/evidence/m5-commerce-closure-20261115/README.md) confirms the invoice sender remains absent/OFF and customer enrichment needs commissioned merchant read authority. | Verify the exact WORK installation scopes and approved merchant read context when authorized. Financial execution stays gated. |
| M6 | Planned, Implemented locally, Locally tested, Remote checkpoint verified, Integration tested | [Integrated booking evidence](https://github.com/JILLOnline/JILL-WEB/blob/f4ec733e0dfdab5bb37f15df7b8935a2216105e9/docs/evidence/m6-seven-day-integration-20261116/README.md) covers seven-day claims, atomic confirmation and confirmed-only Calendar. The new [reschedule/cancel/release audit contract](https://github.com/JILLOnline/JILL-WEB/blob/0fa3e041a6e3403c60a02b52930848c9736f7320/docs/EVENT_BOOKING_LIFECYCLE_AUDIT_CONTRACT.md) is drafted and independently reviewed; lifecycle behavior remains Planned. | Review the explicit amendment, reschedule-payment, cancellation and role policies under [#192](https://github.com/JILLOnline/JILL-WEB/issues/192), then extend the existing booking owner with atomic lifecycle revisions and release audit. Inbox archive/delete/move never substitutes for booking cancellation. Provider integration stays gated. |
| M7 | Implemented locally, Locally tested, Remote checkpoint verified, Integration tested | [Catalog access integration](https://github.com/JILLOnline/JILL-WEB/blob/6588f1a8ad7f3592778e697f5ffcb7e1a8cce466/docs/LOCAL_SOURCE_INTEGRATION_PLAN.md#m7-catalog-access-on-the-combined-work-candidate) brings the existing post-read Owner check into the Quote Studio, commerce and booking candidate. Five focused fixtures passed. Paging and title search still use Shopify, and denied reads withhold records. | Review the combined candidate under [#199](https://github.com/JILLOnline/JILL-WEB/issues/199). Verify authenticated Owner readback when authorized, and obtain the staff capability matrix before expanding access. |
| M8 | Planned | [#200](https://github.com/JILLOnline/JILL-WEB/issues/200) requires a joined, authenticated WORK journey. My JILL signed preview awaits the app link. | Capture candidate URL, verified app and source IDs, and marked Owner/A/B/guest results after login. |
| M9 | Planned | [#201](https://github.com/JILLOnline/JILL-WEB/issues/201) tracks storefront finish. Theme Core and ACCOUNT have distinct source lanes and targets. | Review WORK visual and functional acceptance findings before selecting a storefront change. |
| M10 | Planned | [#202](https://github.com/JILLOnline/JILL-WEB/issues/202) covers release, rollback, and operations. Final visual/a11y, performance, rapid interactions, error recovery, and cleanup remain open. | Inventory release and rollback evidence after M8. Retain branches and recovery artifacts pending review. |

## Environment and release registry

| Target | Artifact or version | Evidence | Rollback and remaining gate |
| --- | --- | --- | --- |
| WORK Shopify Account app | `JILL HQ — WORK` on `jill-work.myshopify.com`, app ID `433779736577`. Reported installed `jill-hq-work-9`, version `1201397760001`. | [Historical October receipt](evidence/work-app-scope-release-2026-10-19.json) independently verified active `1172776681473` at that time. Current app/version pairing and source identity are unverified. | Link the existing app locally, verify active version and WORK installation, and capture current rollback artifact before preview. Historical artifact IDs are retained evidence. |
| WORK HQ and gateway | Current active Worker/traffic assignment unverified at this checkpoint. | [Historical HQ Worker QA](QA_CERTIFICATION.md) and [runtime evidence](evidence/work-runtime-owner-2026-10-19.json). | Re-read exact provider versions and same-service binding/traffic pins under separate authorization. |
| WORK Google QA | Dedicated detail/search web app v11. | [PR #213](https://github.com/JILLOnline/JILL-WEB/pull/213) records authenticated failure and nonexistent-request readback at that time. Current runtime mapping unverified. | Keep historical v9 source pin. Google preflight and any runtime change remain gated. |
| WORK storefront | ACCOUNT theme source tracked above. Current deployed theme/version unverified at this checkpoint. | [Theme connections](https://github.com/JILLOnline/JILL-WEB/blob/7e52c97381b3e217fa3e3efd77b086938e95bd6d/docs/architecture/ACCOUNT_THEME_GITHUB_CONNECTIONS.md). | Verify the existing WORK theme and role before any separately authorized release. ACCOUNT is the storefront lane. |
| LIVE | Protected production. Current theme/App/Worker versions unverified at this checkpoint. | [Release policy](https://github.com/JILLOnline/JILL-WEB/blob/7e52c97381b3e217fa3e3efd77b086938e95bd6d/docs/architecture/RELEASE_POLICY.md). | No changes in this assignment. Require component-specific approval and exact rollback pins. |
| KEEP | Protected rollback baseline. No separately verified KEEP deployment. | Source ref above and [rollback runbook](https://github.com/JILLOnline/JILL-WEB/blob/7e52c97381b3e217fa3e3efd77b086938e95bd6d/docs/architecture/ROLLBACK_RUNBOOK.md). | Preserve the source pin and recoverable artifacts. No KEEP changes. |

WORK extension handles and source UIDs are owned by the canonical TOMLs for
[Dashboard](../extensions/jill-account-dashboard/shopify.extension.toml),
[Coupons](../extensions/jill-account-coupons/shopify.extension.toml), and
[Account Home](../extensions/jill-account-home/shopify.extension.toml).
The [WORK app guard](../scripts/verify-rewards-work-target.mjs) owns the
pinned app Client ID and local target checks. Match installed extension
identity and current artifact receipt independently.

## Local-only work, failures and authorization

- The existing HQ checkout has an uncommitted edit in
  `services/jill-order-desk/app-home/app/routes/app.requests.tsx` on
  `a29bd559` plus pre-existing untracked `.worktrees/` and `.wrangler/`.
  The dirty route is preserved as comparison evidence. The verified HQ Requests
  editor review uses the committed portal binding and provides the tested
  resolution. Its change is in `WorkRequestQuickActions.tsx`, the browser and
  PR #205 row tests, and `docs/JILL_HQ_VISUAL_SYSTEM.md`. Compare against the
  review branch before moving the change into any other lane. Other local
  worktrees are recovery inventory and remain preserved.
- The earlier notification commit
  [4a823e18](https://github.com/JILLOnline/JILL-WEB/commit/4a823e18622e87c575bb9f8d8ac9015524ca428d)
  resolves. The bounded search for `33356440d37ca7447d55df51545a3596d78c3115`
  and its original canary ended without recovery. The new review branch
  documents its source-only reconstruction. Exact installed v9 source
  correspondence remains unestablished.
- Shopify CLI reported authentication required; the local prerequisite is
  `local_work_app_link_missing`. On the Owner's computer, sign in through the
  browser prompt from `npm run rewards:work:link`. Run
  `npx --no-install shopify app versions list --config work --json` and confirm
  the exact app and installation before `npm run myjill:work:preview:signed`.
  Approval covers the signed, temporary WORK preview. A candidate URL and
  marked-account results remain pending.
- Non-force pushes to scoped WORK development/review branches are approved
  after workflow safety review. No merge, permanent publication, backend
  activation, schema or flag changes, real orders or payments, external sends,
  Google preflight, LIVE/KEEP changes, personal Chrome takeover, or destructive
  Git operations. Contact remains gated. External customer notification
  dispatch remains gated behind the existing reservation in
  [PR #73](https://github.com/JILLOnline/JILL-WEB/pull/73).

## Checkpoint maintenance

Update scoped evidence, outstanding failures, changed-file references and
the next action in the same state update. Use immutable commit links for
test details and provider receipts, and label historical observations by
date. Run `node scripts/check-project-continuity.mjs` before committing. Run
it with `--verify-remote` when checking the branch snapshot against GitHub.

### Continuity handoff

The review updates `AGENTS.md`, `CLAUDE.md`, `README.md`,
`.github/copilot-instructions.md`, and this state document. The read-only
`scripts/check-project-continuity.mjs` guard and its source-only Actions
workflow validate structure without provider credentials. The current review
SHA is discoverable from the canonical continuity branch ref. Earlier
checkout branches retain their existing entry files until the infrastructure
is reviewed and adopted through the normal GitHub process.

At the initial continuity checkpoint the local guard passed, the remote mode
matched the then-recorded ten registry heads, and isolated negative checks rejected broken links, invalid
evidence states, unsupported release claims, conflicting entry instructions,
duplicate ownership labels, and malformed SHAs.

The [initial continuity Actions run](https://github.com/JILLOnline/JILL-WEB/actions/runs/45937235868)
passed on `9f09b4920a5ee7e6ba87a83f5958a497204db688`.


## Controlled adoption review

Each verified review head below changes only `AGENTS.md`, `CLAUDE.md`, and
`.github/copilot-instructions.md`. Existing local domain rules stay in place.
Each checkout points back to this branch for the single maintained project
state. No application files, state-document copies, workflow changes, or
deployable artifacts are part of these diffs.

| Proposed PR base | Review head | Verified remote SHA | Workflow implications |
| --- | --- | --- | --- |
| `jill/copilot-hq-myjill-handoff-20261111` | `jill/work-continuity-adopt-hq` | `6576fafc18308c00fcdc92fc8462f08a21edbb78` | No tracked PR or base-push filter matches the current three-file diff. |
| `jill/myjill-customer-notifications-review` | `jill/work-continuity-adopt-myjill` | `94cfb96122c2b674f2b793941a3950ed3f7dc570` | No tracked PR or base-push filter matches. |
| `jill/quote-lifecycle-recovery-20261127` | `jill/work-continuity-adopt-quote` | `55467bef52d70df97a38714f1e83a7b364a842d8` | No tracked PR or base-push filter matches. Keep commerce and booking milestone refs as recovery pins. |
| `jill/rewards-work` | `jill/work-continuity-adopt-accounts` | `f6695689be7f346327d4d66d2f92caf3346834dd` | Account WORK source CI matches PR and base push. Existing release commands stay gated. |
| `jill/theme-core` | `jill/work-continuity-adopt-theme-core` | `05ba80f6c8460fd5a06f2f2d551a8ff817b3b431` | Theme Core PR validation matches, with deployment skipped on PR events. The three pointer paths are outside its current base-push deployment filters. |
| `main` | `jill/work-continuity-adopt-main` | `e91ebddea267a29202212e3aaca271ea4ef09f1a` | Default-branch discovery only. Its historical account deployment can run for push changes to scripts, extensions, package or workflow paths. The current three pointer paths are outside those filters. |

The six review pushes matched no tracked workflow. Review the current base,
exact PR diff and workflow filters again before opening or merging a PR.
Keep this continuity branch as the update target. Start with default-branch
discovery and the HQ, My JILL and Quote review lanes. Treat Theme Core and
Accounts adoption as separate reviews. Defer `ACCOUNT` because it is Shopify
connected and its certification matches all pushes to that branch. Keep
LIVE, KEEP and the preserved milestone refs outside adoption. No PR was
opened and no base branch was advanced.

## Management and lifecycle contract checkpoint

The [four-file source review](https://github.com/JILLOnline/JILL-WEB/commit/0fa3e041a6e3403c60a02b52930848c9736f7320)
descends directly from `6588f1a8`. It adds the management and Events contracts,
updates the existing visual-system direction and records
[review evidence](https://github.com/JILLOnline/JILL-WEB/blob/0fa3e041a6e3403c60a02b52930848c9736f7320/docs/evidence/management-lifecycle-contracts-20261127/README.md).
No application code or tested HQ editor was copied between lanes.

Independent review found no critical/high-severity issue. Both requested
clarifications were incorporated: correction/withdrawal cannot reuse the
existing new-reply/email-outbox path, and request actions that leave a
confirmed booking active must show that consequence and its booking link.
Document checks resolved 37 distinct relative targets and six immutable blob
targets; whitespace checks passed. No unchanged app build, database or browser
suite was rerun or presented as new acceptance.

Shell publication lacked GitHub credentials. The approved GitHub connection
created the identical reviewed tree `4bde82eda89f552c3ff40c437792fd81d1bb18f7`
and verified review head `0fa3e041a6e3403c60a02b52930848c9736f7320`. The original
local commit `e88c5defc25aaa38c3b3e90c8ae4a6607dbc6bce` is content-equivalent
and remains preserved locally. The source review's 12 tracked workflow
definitions contain no matching push filter for its new branch. This
continuity update is separately subject to the read-only continuity workflow.

The prior [read-only continuity run](https://github.com/JILLOnline/JILL-WEB/actions/runs/45938163712)
was independently verified successful for `85158b02`.
`node scripts/check-project-continuity.mjs --verify-remote` passed and verified
all 20 advertised branch heads, including the new documentation review branch.
The current local continuity guard and `git diff --check` also passed. Runtime
identities, Owner app linking, signed WORK acceptance and all release gates
remain as recorded above. No PR, application-base advancement, deployment,
schema/flag change, provider operation or customer send accompanies this work.
