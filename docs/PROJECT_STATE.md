# JILL-WEB current engineering state

**Checkpoint date:** 2026-12-02 America/New_York. The GitHub branch
`jill/work-engineering-continuity-review` is the operational checkpoint for
all lanes. Start with [AGENTS.md](../AGENTS.md). [Delivery Dashboard #203](https://github.com/JILLOnline/JILL-WEB/issues/203)
and its milestone issues own scope and acceptance criteria. The
[November 11 handoff](JILL_HQ_MYJILL_COPILOT_PLAN_20261111.md),
[October integration plan](WORK_UNIFIED_INTEGRATION_MILESTONES_20261023.md),
and [project context](PROJECT_CONTEXT.md) are dated context.

## December 2 WORK reconciliation

The December 1 provider receipts supersede the older v74, v81, v9 and
Accounts staging observations for the two running releases. Keep earlier
records as historical evidence. A fresh Cloudflare read returned HTTP 401
and a fresh Shopify app-version read was unavailable in this session.
Verify current WORK allocation and installation before release.

- HQ v82 (`d24915fb-aad4-4c95-94f1-da0345fc973e`) was at 100% on
  deployment `3f26141b-e146-4d81-9e82-b3822399e1b5`. The Cloudflare
  version receipt names `ef68617d32e82d1be6b69423644c69a59ce9f0f9`.
  Verified Git tree `44e0ef1953febc1b05ec66bfbe029f040a0523ca` and
  the dist manifest SHA-256
  `e8b8151d178a92c42c061e810da392360303d43cc0575f238e2c8591730991cb`.
  The local v82 source bundle SHA-256 is
  `25d70f286cbb3f1f8d1b1c31ba492ee8e823df1849d868c16bc2cfa2f899ccbc`.
- Shopify WORK listed [version 1275317583873](https://dev.shopify.com/dashboard/169351823/apps/433779736577/versions/1275317583873)
  active as `work-myjill-notifications-refresh-31d7047`, naming
  `31d7047229a8ae8fa07d985c7932a034f2f2a36e`. The original local
  checkout contains tree `2da181640943a4df19a09c59f8a7f097619bcf2f`.
  Its unpublished branch tip `9b3c3e1027522e72a97883abb7008663e84b61be`
  adds the AGENTS handoff only. Preserve the existing app and extension IDs.
- All four review refs below have trees identical to their pre-revert
  commits. They remain distinct source lines. The signed reply evidence
  branch includes the staged Accounts changes. The running v82 and
  `31d7047` source pins remain local.
- HQ visual source `67597bb8917d55c01ea2d22955756e08af078c6b` is a
  separate candidate. The handoff reports local recovery
  `19a3bbb9bbf000caec6707d56bd493b2193bb7fa` matching
  `97ac8b8604de67dddbbc2ca0b521e38d3a7289e2`. This session cannot
  access that isolated checkout or the release package. Prior checks
  passed typecheck, production build, Wrangler dry run and focused
  mounted tests. Two legacy guards expect `inboxStats`, already absent
  in v82. Retrieve the existing bundle and package, compare the trees and
  verify provider access before staging. The Owner handles visual acceptance.
- Cloud publishing remains reverted at
  [b6080e77](https://github.com/JILLOnline/JILL-WEB/commit/b6080e772bb7e08a65757f26516e83f1c9c6769a).
  Its Git tree matches the pre-setup baseline.

See [Dashboard #203](https://github.com/JILLOnline/JILL-WEB/issues/203) for
scope, release gates and joined acceptance.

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
is now drafted and independently reviewed. Requests row/page selection and
Archive/Restore are implemented and locally tested on the M1 review branch.
Events lifecycle writers, all-matching selection, Move/Trash/Edit and Contact
and Messages management remain Planned. No Requests Archive/Restore runtime
activation is established by the source implementation.

## Source branch registry

These are GitHub branch heads verified on the checkpoint date. Artifact IDs
and rollback evidence appear in the environment registry. The continuity
branch's own checkpoint identity comes from its GitHub ref and commit
history.

| Lane | Branch | Verified remote SHA |
| --- | --- | --- |
| HQ | `jill/copilot-hq-myjill-handoff-20261111` | `a29bd559dfc5b1df177da64e297cc6f3a338f230` |
| HQ Requests editor review | `jill/work-hq-requests-editor-review` | `20b678269e6a77e000d5876f12cd6bf95bd362ed` |
| HQ Requests Archive/Restore milestone | `jill/work-hq-request-management-m1-20261127` | `24b9b37e05f15d236d101dcd36474347d519de2e` |
| My JILL customer notifications recovery | `jill/myjill-customer-notifications-work` | `c591feca6f3d686cd88dc080b209d0f544fa791a` |
| Staged Accounts reply alert recovery | `jill/work-accounts-v9-reply-alert-review` | `ef4d83cc0267c4236069ac2c4ec7b881f1e37466` |
| Signed Accounts reply evidence recovery | `jill/work-account-reply-evidence-review` | `2cdebc91c6725d88fc14d520fd14bc2179b6f2fd` |
| Rewards bulk review recovery | `jill/work-rewards-bulk-review-selection` | `1703ce3a8445f89583eb6b96ee672ae3cf2bce3b` |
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
| M1 | Implemented locally, Locally tested, Remote checkpoint verified | [Corrected Archive/Restore candidate](https://github.com/JILLOnline/JILL-WEB/commit/3b4a8ff81144f25763121e4b8fa1e30259e42f76) passed actual SQLite with migrations 0010 and 0011, populated legacy data, Archive/Restore/Archive revisions 1/2/3, stale rejection, atomic rollback, and original receipt recovery after lost acknowledgment and source revision change. The focused SQLite fixture was independently rerun successfully. Typecheck, build, archive/search and mounted Requests checks at 390, 768 and 1440 px remain the candidate's recorded evidence. [Authenticated WORK metadata readback](evidence/work-hq-management-provider-readback-20261127.json) now pins the active version, traffic and D1 schema: neither archive migration is applied and the archive flag is absent. All-matching selection, Move/Trash/Edit, Contact and Messages management remain Planned. | Validate the separate HQ visual package against [v82](#december-2-work-reconciliation) first. Reconcile newer Archive evidence and confirm the signed WORK management flow before extending it. |
| M2 | Implemented locally, Locally tested, Remote checkpoint verified | The My JILL review commit passed mounted account recovery, extension bundles, canary guards and Rewards v13 checks. [Source reconciliation](https://github.com/JILLOnline/JILL-WEB/blob/02112d178b2e1525286b472d619cfa3e5abe2a54/docs/WORK_MYJILL_CUSTOMER_REPLY_ALERTS.md). | Use exact [Shopify WORK source](#december-2-work-reconciliation) as the light-polish base. Recheck active version and exercise the joined signed account flow. |
| M3 | Planned, Owner accepted, Locally tested, Remote checkpoint verified | Owner acceptance covers existing My JILL Messaging only. Candidate notification layout has mounted A/B/guest and exact navigation proof. [#212](https://github.com/JILLOnline/JILL-WEB/pull/212) covers source intake, [#213](https://github.com/JILLOnline/JILL-WEB/pull/213) the Google QA detail pin, and [#214](https://github.com/JILLOnline/JILL-WEB/pull/214) staff notifications. The [individual/bulk management contract](https://github.com/JILLOnline/JILL-WEB/blob/0fa3e041a6e3403c60a02b52930848c9736f7320/docs/HQ_REQUEST_MESSAGE_MANAGEMENT_CONTRACT.md) is Planned; content corrections, Trash/folders and Contact/Messages bulk management writers remain Planned. New Contact activation and external dispatch remain gated; existing enabled Contact flags are metadata observations without signed acceptance. | Source: define the exact editable-field/customer-visibility semantics and extend existing single-item owners with independent metadata/content revision checks before bulk coordination. WORK: verify the existing reply alert and exact owned conversation entry after app linking. |
| M4 | Implemented locally, Locally tested, Remote checkpoint verified, Integration tested | Exact-operation HTTP/SQLite Save/Reload now passes with source/revision CAS and authoritative receipt recovery. Mounted cross-tab and UI guards passed. [Recovery evidence](https://github.com/JILLOnline/JILL-WEB/blob/66a479dfbd85de11c854ece2de28ccb6050f2c9d/docs/WORK_QUOTE_OPERATION_RECOVERY.md). | Review the source integration, then begin authenticated WORK Save/leave/reload when the exact candidate and runtime authorization are established. |
| M5 | Implemented locally, Locally tested, Remote checkpoint verified, Integration tested | Calculation, quote decisions, draft intent, native Order and invoice fixtures passed. [Commerce closure evidence](https://github.com/JILLOnline/JILL-WEB/blob/8a9f4dcfe1abb916f5b9d54ca0b23efda11c9eed/docs/evidence/m5-commerce-closure-20261115/README.md) confirms the invoice sender remains absent/OFF and customer enrichment needs commissioned merchant read authority. | Verify the exact WORK installation scopes and approved merchant read context when authorized. Financial execution stays gated. |
| M6 | Planned, Implemented locally, Locally tested, Remote checkpoint verified, Integration tested | [Integrated booking evidence](https://github.com/JILLOnline/JILL-WEB/blob/f4ec733e0dfdab5bb37f15df7b8935a2216105e9/docs/evidence/m6-seven-day-integration-20261116/README.md) covers seven-day claims, atomic confirmation and confirmed-only Calendar. The new [reschedule/cancel/release audit contract](https://github.com/JILLOnline/JILL-WEB/blob/0fa3e041a6e3403c60a02b52930848c9736f7320/docs/EVENT_BOOKING_LIFECYCLE_AUDIT_CONTRACT.md) is drafted and independently reviewed; lifecycle behavior remains Planned. | Review the explicit amendment, reschedule-payment, cancellation and role policies under [#192](https://github.com/JILLOnline/JILL-WEB/issues/192), then extend the existing booking owner with atomic lifecycle revisions and release audit. Inbox archive/delete/move never substitutes for booking cancellation. Provider integration stays gated. |
| M7 | Implemented locally, Locally tested, Remote checkpoint verified, Integration tested | [Catalog access integration](https://github.com/JILLOnline/JILL-WEB/blob/6588f1a8ad7f3592778e697f5ffcb7e1a8cce466/docs/LOCAL_SOURCE_INTEGRATION_PLAN.md#m7-catalog-access-on-the-combined-work-candidate) brings the existing post-read Owner check into the Quote Studio, commerce and booking candidate. Five focused fixtures passed. Paging and title search still use Shopify, and denied reads withhold records. | Review the combined candidate under [#199](https://github.com/JILLOnline/JILL-WEB/issues/199). Verify authenticated Owner readback when authorized, and obtain the staff capability matrix before expanding access. |
| M8 | Planned | [#200](https://github.com/JILLOnline/JILL-WEB/issues/200) requires a joined, authenticated WORK journey. My JILL signed preview awaits the app link. | Capture candidate URL, verified app and source IDs, and marked Owner/A/B/guest results after login. |
| M9 | Planned | [#201](https://github.com/JILLOnline/JILL-WEB/issues/201) tracks storefront finish. Theme Core and ACCOUNT have distinct source lanes and targets. | Review WORK visual and functional acceptance findings before selecting a storefront change. |
| M10 | Planned | [#202](https://github.com/JILLOnline/JILL-WEB/issues/202) covers release, rollback, and operations. Final visual/a11y, performance, rapid interactions, error recovery, and cleanup remain open. | Inventory release and rollback evidence after M8. Retain branches and recovery artifacts pending review. |

## Environment and release registry

The [consolidated HQ development branch](https://github.com/JILLOnline/JILL-WEB/commit/ab2433d411b456604683913c6bd5cc1d531c59e2)
combines Requests custom folders and bulk status/stage editing, Contact
cross-page actions in automatic 50-ticket batches, conversation Archive/Restore,
and private individual Custom Order message organization. Typecheck, canary
build, Wrangler dry run, SQLite and focused mounted Chromium checks passed.
One Contact action processed 103 tickets in the browser fixture. A 5,000-ticket
snapshot safety cap remains.

The consolidated development artifact manifest SHA-256 is
`4895041d40fcfa034266de11ca55136637aa25b7f4b02f72724ac4bb073bfbbc`.
Its WORK package uses proposal migrations 0012–0016, retains the existing
Archive gate, and adds the Contact status, Contact organization, conversation
archive and individual message archive gates.
The [consolidated WORK package](WORK_HQ_MANAGEMENT_CANDIDATE.md) pins the
artifact, five SQL hashes, gate changes, preflight and rollback.
Provider readback confirmed version 70 at 100% and version 69 at 0%
for rollback under deployment `1ba2e94e-5562-41e5-9843-bfdc9a5d9d63`.
Migrations 0012–0016 were already applied. Public WORK health confirmed
database readiness. Signed checks await the Owner’s Shopify session. Development-only [conversation
cross-page selection](https://github.com/JILLOnline/JILL-WEB/commit/7588ab043c3fa044a7ea24638febbe1e514e7f9a)
passed mounted checks for the complete, bounded signed Requests feed.
The [newer consolidated source](https://github.com/JILLOnline/JILL-WEB/commit/a48cc5cda2b55237c33854dc16bcc123e903983e)
adds shared custom folders for Contact and private individual Contact
message placement. SQLite and typecheck passed after integration. Proposal
migrations 0018 and 0019 are separate from the staged version-70 package.

[Rewards journal source](https://github.com/JILLOnline/JILL-WEB/commit/831f2076c0e5799e17f3f6cf27e93a9b7ae9e6fd)
adds HQ Shopify member lookup, proposed grants/deductions, and receipt-backed
transaction history. SQLite and mounted Chromium passed. The journal records
intent only. [Canonical wallet source](https://github.com/JILLOnline/JILL-WEB/commit/77a5efb940c38fd5d65dbf0a43d487431cba1414)
adds gated atomic manual balance/history writes and adjustment-aware refund
and redemption calculations. Focused wallet and v13 regression tests passed.
The [Shopify member directory](https://github.com/JILLOnline/JILL-WEB/commit/2b9a2c108b978c499b3b89ff528eaa41b76650f2)
adds search, cursor paging, wallet balances and cross-page selection for the
existing bulk journal workflow. [WORK Rewards commissioning](WORK_HQ_REWARDS_COMMISSIONING.md)
pins the integrated HQ activity and member candidate, proposal 0017 and
a wallet-only Apps Script bundle based on the running v13 watchdog source.
Focused SQLite, signed transport fixtures and mounted Chromium at 390/1440
passed. WORK still serves version 70. Approved D1 proposal 0017 is ledger
entry 13. Verified inactive version 72 `5b677b3a-0e6e-407c-b2df-0df3f3478d01`
preserves the 30 version-70 bindings, adds the wallet secret binding and
endpoint, and keeps both Rewards gates off. Owner Google sign-in succeeded.
Existing WORK Apps Script deployment now serves numeric v7 from
`6a5b50a5`, with v6 retained for rollback and execution disabled. Watchdog
verified v13 and healthy infrastructure, sweep and promotions. Next gate
is signed journal acceptance. Provider deployment
`f473a28b-c58e-4ff6-97f0-c89a476f37e5` serves v73
`a2d9415f-0b21-4d9b-8772-f427b1a50782` at 100% and retains v70 at 0%.
Public health matches v73. Wallet execution remains disabled.

[Campaign and Customer 360 development](https://github.com/JILLOnline/JILL-WEB/commit/7a191fad8ac7c16b97f21ec80427132e56e971d1)
adds four configurable event templates, canonical wallet apply/retry,
queued/applied/failed/reversed reporting, and a customer profile with
purchases, tags, issued coupons and Rewards context. SQLite, focused
Chromium at 390/1440, typecheck and canary build passed. The event
templates have preview rules. Trusted automatic event dispatch is still
open. Campaign proposals 0020–0021 remain separate from WORK commissioning.
[Levels development](https://github.com/JILLOnline/JILL-WEB/commit/fcdf4dbd6cb31a1d42fb25ff0f79369faa0fe122)
adds a revisioned HQ policy editor and Customer 360 qualification from
Shopify lifetime points. SQLite and Chromium at 390/1440 passed. Proposal
0022 and its feature gate remain outside version 73.
The [consolidated candidate](https://github.com/JILLOnline/JILL-WEB/commit/31a75d3b1c9da4584d735bfd264038a7e614cd34)
now serves v74 `5996e440-2b68-488b-b3ea-4ff8b7b1df37` at 100% under
deployment `4b1a0d61-3c82-45ff-8739-c52b4cae2a32`.
WORK applied migrations 0018–0023 as ledger entries 14–19. All expected
schema objects passed readback and foreign-key checks. Version 73 is
retained at 0%. The pending execution package is rebased on v74; all
financial and publication gates remain off.
[My JILL giveaway entry and history](https://github.com/JILLOnline/JILL-WEB/commit/ecd3d8c3cd72c97f46d4a158ba826911fb1f3b39)
are source-only behind separate publication gates and proposal 0024.
[Gated automatic giveaway drawing](https://github.com/JILLOnline/JILL-WEB/commit/c4b31010b91488c85e762467caf1f3e51967074e)
shares the immutable manual draw receipts and awaits proposal 0025
and cron approval. SQLite and the canary build passed.
[HQ automation history](https://github.com/JILLOnline/JILL-WEB/commit/d81e9b56e16f002440124fa5e94374880e52fc8f)
adds scheduled draw outcomes, Owner retries and campaign wallet exception links.
The next consolidated local HQ artifact and isolated proposals 0024–0026
are pinned in the commissioning record. Gateway v20 source was recovered from its provider source map and a
minimal successor plus the My JILL local extension builds are pinned.
Shopify Owner CLI authorization is pending for app-version rollback
readback. WORK still serves v74.
[Automation history search](https://github.com/JILLOnline/JILL-WEB/commit/018af017742c4d08a90bb95fa28b2f989c918f54)
adds status filters and cursor pagination without changing the pinned
release artifact.
[Campaign exception recovery](https://github.com/JILLOnline/JILL-WEB/commit/63cbff1c690bb2dc752510de6c6f6211ffc4947e)
adds a directly paged outstanding-exception query and gate-controlled
retry of the original award from the automation screen. SQLite, typecheck,
and canary build passed. Authenticated Shopify CLI now verifies active app version
`jill-hq-work-9`, with a matching linked configuration and native
Shopify extension build from pinned source. Combined staging is verified: HQ v75, gateway v21, Shopify unreleased
version `1270351134721`, and proposals 0024–0026 applied. All three
active versions remain unchanged. Store-side installation readback
remains before activation. [Merchant giveaway participation history](https://github.com/JILLOnline/JILL-WEB/commit/71a405e500728dd02e79296a25fa576a800c8e2d)
adds paged entrants, draw and fulfillment status, and links to Customer 360.
It remains outside the staged release source.
[My JILL prize claims](https://github.com/JILLOnline/JILL-WEB/commit/d0ac99f71c11faa287e3541a05743cfb78a8bbb5)
record a verified winner’s claim and expose it to the merchant in HQ.
The claim gate and proposal 0027 remain outside the staged package.
[Points prize fulfillment](https://github.com/JILLOnline/JILL-WEB/commit/9f8c8cf2d03ed66da26cfc860e3448bf21568fd6)
atomically queues one canonical Rewards intent per claimed winner,
replays the original receipt, and shows the applied wallet receipt in HQ.
Proposal 0028 and the prize gate remain outside staged versions.
[Shopify product prize receipts](https://github.com/JILLOnline/JILL-WEB/commit/1cf65afed190b411afc5288afad22dc8338541bf)
verify a fulfilled, zero-price Shopify prize line for the claimed
winner and expose the verified state in My JILL. Proposals 0027–0029
are pinned for subsequent review. No staged artifacts were changed.
[My JILL prize activity](https://github.com/JILLOnline/JILL-WEB/commit/004f3097b95a74e5c7149f08dd4880a9733138b6)
shows actionable claim alerts and signed pending, applied and reversed
points states without exposing internal operation IDs.
[Rewards access repair](https://github.com/JILLOnline/JILL-WEB/commit/95a6bf135d849b21ef8df1dbd2e030921d23529f)
matches Shopify's online customer scope implication and adds actionable
denial UI. Owner D1 binding exists. Signed Settings readback of the
affected session remains pending. Local v74 hotfix is built and pinned;
v74 and staged v75 are untouched.

### Rewards release reconciliation — 2026-12-01

Authenticated Shopify Admin readback on `jill-work.myshopify.com` verified
installation `gid://shopify/AppInstallation/738058829959` belongs to
`gid://shopify/App/433779736577` and grants both `read_customers` and
`write_customers`. The installation gate is satisfied. The affected Owner's
online scope and signed journal acceptance are still open. The most recent
recorded Shopify version pins remain active Shopify v9 `1201397760001`
and unreleased `work-giveaways-d81e9b56` `1270351134721`.

Authenticated Cloudflare deployment readback confirmed HQ v74
`5996e440-2b68-488b-b3ea-4ff8b7b1df37` at 100% and v73 at 0% under
`4b1a0d61-3c82-45ff-8739-c52b4cae2a32`. Gateway v20
`4937581a-7f2d-4749-96ca-1a20774295e1` serves 100% under
`3a66dfc7-23d9-4023-973f-821d35225b24`. Separate version lookups verified
inactive HQ v75 `606b17ae-f417-49b8-a765-2627ce0f86a4` and gateway
v21 `bae844d9-b7c4-4356-85f1-55c87095d655`.

Use [the consolidated release-scope repair](https://github.com/JILLOnline/JILL-WEB/commit/0cfd0716a9235a4d4ba1f4344992853553107291),
which applies the pinned repair to `d81e9b56` and changes only its six
authorization, UI and fixture files. Its merchant policy and Owner Settings
code match the pinned repair. The newer [campaigns and prizes source](https://github.com/JILLOnline/JILL-WEB/commit/c2f1f62e46b47ec4d82d81cdd1b40183aa67cb42)
also carries the fix and remains outside this release scope.

The release-scope source passed `node scripts/test-jill-merchant-auth.mjs`,
`node scripts/test-work-reward-automation.mjs`, and
`node scripts/test-work-reward-wallet-adjustments.mjs`. The HQ canary
`npm run check` and Wrangler upload dry run passed with the repository
configuration. That configuration has Rewards journal disabled and is a
verification build. Packaging for upload must use the approved provider
binding set. The Rewards mounted browser test passed at 390 and 1440 pixels
in a fresh headless browser with a Windows path correction in local commit
`c976ee1d7e252e3cf94a8e69df17b65071bd3ebc` on
`jill/work-giveaways-rewards-access-verification`, in the persistent
`JILL-WEB-REWARDS-CONTINUITY` checkout.

Next: request approval to inactively upload the pinned `95a6bf13` HQ hotfix
with v74 bindings and the same flags, no migrations, and v74 traffic at
100%. Then verify the uploaded provider ID and request its separate
activation with v74 as rollback. Run signed Settings readback and record and
reload a marked journal intent with the Owner, confirming an unchanged
balance and no application receipt. Replace v75 with a newly pinned
`0cfd0716` artifact preserving the v75 configuration. Refresh Shopify app
version readback before requesting coordinated activation with gateway v21
and the staged My JILL version. Retain the verified repaired HQ baseline,
gateway v20 and Shopify v9 for rollback. Refresh D1 ledger readback before
activation. Wallet execution needs a successor built on the repaired HQ
baseline, signed acceptance and separate financial approval. Cron and prize
gates remain separate. This checkpoint supersedes the earlier v75
activation instructions for HQ.

### Inactive authorization repair preflight

The Owner approved an inactive upload of the pinned `95a6bf13` package
with exact v74 bindings and flags. Provider readback found a pre-existing
inactive v76 `1e60d7d8-f5e8-4fd1-bc2a-624a68a590f9` tagged
`rewards-access-95a6bf13`. It preserves all 40 v74 bindings but adds
three true flags: `JILL_WORK_HQ_REWARD_AUTOMATION_HISTORY_ENABLED`,
`JILL_WORK_REWARD_GIVEAWAY_AUTOMATIC_DRAW_ENABLED`, and
`JILL_WORK_REWARD_GIVEAWAY_PUBLICATION_ENABLED`. This version falls
outside the approved scope and is ineligible for activation here. Runtime
settings and handlers match, and wallet apply remains false.

The approved package with manifest SHA-256
`4ffa6ac7c67327d987747c8d8e1bffd1dc6ed45de261b603999374985936b236`
was unavailable in the current workspace and accessible artifact sources.
Recover that exact package, or build and separately approve a replacement
with a fresh checksum and verified v74 binding parity. No upload,
activation or migration occurred in this preflight. Deployment
`4b1a0d61-3c82-45ff-8739-c52b4cae2a32` still serves v74 at 100%.

The [Requests release preparation](WORK_HQ_REQUEST_MANAGEMENT_RELEASE_PREPARATION.md)
records the source-recovery search, migration checksums and rollback sequence.
The [reconstructed Archive/Restore candidate](https://github.com/JILLOnline/JILL-WEB/commit/28106ee8a44095ca4183189c39059e8f9b1f16e8)
passes the canary build, Wrangler dry run, SQLite and mounted Requests checks.
It reproduces all ten recovered CSS paths and 25 of 55 referenced asset
filenames. The server bundle differs. The local artifact manifest SHA-256 is
`c4f8ecbc182c8b238a4ee8db336c36e8fbed92a6a7d2eb37efb034b181968e00`.
Owner-approved inactive upload is verified as Cloudflare version 68
`01502bf7-d92c-4fd5-964e-3a3f87f4b831`. Provider readback matched all 25
binding entries (including four secret bindings), handlers and runtime
settings. Archive gate absent. Deployment
`aa6aacb9-1799-4909-b7eb-e46237b6069a` was the pre-change allocation.
Migration 0010 then 0011 is complete. The dry run for the
same artifact with only `JILL_WORK_HQ_ARCHIVE_ENABLED=true` added passed.
Owner-approved Archive-enabled upload created version 69
`2d184f97-0f10-4f7e-a385-0ce96c091d62`. Independent provider readback matched
version 68's ETag, handlers, runtime and 25 original bindings. The only
addition is `JILL_WORK_HQ_ARCHIVE_ENABLED=true`. Owner-approved activation
set version 69 to 100% and version 67 to 0% in deployment
`59a9fffc-c5de-4bf0-957c-e9a2ec80db60`. Provider allocation and public
health confirmed version 69. Signed Shopify verification remains pending.

| Target | Artifact or version | Evidence | Rollback and remaining gate |
| --- | --- | --- | --- |
| WORK Shopify Account app | `JILL HQ — WORK` on `jill-work.myshopify.com`, app `433779736577`, version `1275317583873`. | [December 1 release receipt and exact source](#december-2-work-reconciliation). | Recorded rollback `work-myjill-notifications-44d560c`. Fresh app-version and signed joined acceptance are pending. |
| WORK HQ canary | `jill-order-desk-canary-work` v82 at 100% on deployment `3f26141b-e146-4d81-9e82-b3822399e1b5` at last readback. | [December 1 allocation, manifest and exact source](#december-2-work-reconciliation). | Recorded rollback v81 `ca4203f5-7428-4e92-b301-6ad7496031e8`. Reverify before staging the separate visual candidate. |
| WORK HQ D1 | `jill-order-desk-work`, database `3f17c186-c794-4e00-8f20-017191373a19`. | [Commissioning records](WORK_HQ_REWARDS_COMMISSIONING.md) show applied proposals through 0026. | Refresh ledger readback before activation. Later proposals require separate approval. |
| WORK gateway | `jill-work-custom-orders-qa`, v20 at 100%, v21 inactive. | [December 1 authenticated provider readback](#rewards-release-reconciliation--2026-12-01). | Retain v20 as rollback for coordinated activation. |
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

### Rebuilt v74-compatible authorization repair

Rebuilt `95a6bf135d849b21ef8df1dbd2e030921d23529f` in the persistent
`JILL-WEB-HOTFIX-95a6bf13` worktree. The 71-file dist manifest SHA-256 is
`ebbc0dc40f95b3bf63b985f51f816f59c2cee168426257ba525b33f95f6fd557`.
The release Wrangler config SHA-256 is
`09bf95aeaf2bf2386901bf6c80d35d4dc94c325842edb99a1d453a60c573ef76`.
Build, typecheck, merchant authorization and Wrangler 4.170.0 upload dry
run passed. The release configuration matches all 33 v74 plaintext
values, the WORK D1 database and version metadata binding, and requires
the five existing secrets by name for inheritance. Secret values were
not read. Plaintext inheritance is disabled so v76's extra flags cannot
carry forward. HQ v74 still serves 100% under deployment
`4b1a0d61-3c82-45ff-8739-c52b4cae2a32`. No upload or migrations took
place. Request approval for inactive upload of this new manifest, then
verify provider binding and runtime parity before requesting activation.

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
  Git operations. New Contact activation remains gated; the metadata receipt
  below records Contact flags already enabled on the active HQ version, without
  establishing signed acceptance or new authorization. External customer
  notification dispatch remains gated behind the existing reservation in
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

## WORK Requests provider preflight — 2026-11-27

The [sanitized authenticated receipt](evidence/work-hq-management-provider-readback-20261127.json)
records Cloudflare account `1cae999d55b9df68a81ad876fb040e60`, the exact HQ
Worker/D1 pair, active and previous versions, deployable-list membership,
all 25 active binding names/types and nonsecret boolean flags, and the two
SELECT-only migration/schema queries. The allocation was read before and
after the inspection and remained unchanged. No secret values or customer
rows were read, and no provider mutation occurred.

Both previously reported management defects are closed at source/local-test
level at `3b4a8ff81144f25763121e4b8fa1e30259e42f76`. An independent isolated
snapshot verified eight Git blob hashes and ran the committed native SQLite
fixture successfully. Source review also confirms retained in-page operation
IDs and inputs for uncertain retries. This metadata checkpoint did not rerun
unchanged browser/build suites or establish signed WORK behavior.

The active version is number 67, tagged `hq-polish-567a9e4`, with script ETag
`9ae354ea8fef3b5f3004bfa8193cb96d3303718b4480a308af8c48209993d03a`.
Its annotation is not a complete source mapping: the GitHub commit API returned
422 for `567a9e4`. The isolated management review is not established as a
superset of that running artifact. Recover its source or a verified reproducible
artifact manifest before constructing the release candidate. Preserve the
current assets, exported `JillContactPrivate` handler, bindings and flags;
historical release profiles and source-manifest defaults are not current
runtime configuration.

Actual schema inspection found neither `jill_work_request_archive` nor
`jill_work_request_archive_operations`, and no archive index. Migration history
contains only 0001 through 0005. Therefore the scoped proposal must account for
[0010](https://github.com/JILLOnline/JILL-WEB/blob/3b4a8ff81144f25763121e4b8fa1e30259e42f76/services/jill-order-desk/archive-proposals/0010_work_request_soft_archive.sql)
followed by
[0011](https://github.com/JILLOnline/JILL-WEB/blob/3b4a8ff81144f25763121e4b8fa1e30259e42f76/services/jill-order-desk/archive-proposals/0011_work_request_management_revision.sql),
not 0011 alone or a generic application of all pending migrations. Refresh the
schema and traffic pins immediately before any separately approved mutation.
Retain current version `fa3f402d-3366-4d89-929e-df469a8c02d8` for rollback;
its deployable status does not by itself certify compatibility after migration.

Next: finish source/artifact reconciliation, exact candidate and migration/
activation/rollback preparation, while the Owner completes the existing
Shopify app link. Then present the concrete WORK-only approval. After approval,
verify signed single and bulk Archive → reload → Restore → reload with marked
WORK records and capture the usable preview. Keep Move/Trash/Edit, all-matching
selection, Contact and Messages management progressing as separate source work
without treating this first increment as the complete management requirement.

The continuity guard passed and verified 21 advertised GitHub checkpoint
SHAs. Whitespace and receipt-consistency checks passed. Independent review
confirmed the runtime observations, source-mapping gap and release boundaries.

This checkpoint changes only the existing state document and the metadata
receipt. Workflow review found only the read-only continuity workflow matches
this branch; no application release workflow is triggered. No application base,
Shopify app, database schema, feature flag or traffic allocation was changed.
