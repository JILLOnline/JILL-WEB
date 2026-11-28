# WORK Rewards commissioning

Targets are WORK shop `jill-work.myshopify.com`, Worker
`jill-order-desk-canary-work`, and D1 `3f17c186-c794-4e00-8f20-017191373a19`.
Version 74 serves WORK with the journal enabled and wallet execution disabled.

| Candidate | Pin |
| --- | --- |
| HQ Worker source | `fd3787d0d3d079a9a4efc8fe1587fd57aef69925` (runtime files built from identical runtime source at `6f850185`) |
| HQ Worker artifact | SHA-256 `b60c46b20c7e992f8c0477a9229e0bd412f1078399e1705296b0a636cc20680b` of the sorted built `dist` SHA-256 manifest |
| Apps Script wallet source | `6a5b50a54e6c8b9dfd7d6bf724c2da40adbfe31d` |
| Apps Script wallet bundle | `44e9fb03c73ebef9d5d5a932f3437be05b3a55bf9b27b00df25a99d4b54e6350` |
| Apps Script promotions bundle | `a75a723d5956cf1759dce1752bc6f781007c2ef2d8bead31ca79c281f462a322` |
| Apps Script manifest | `22a99d6bb8106193e37f8bea29e161fbe4e19a6e009c9b655bfe1b10f62eaa7c` |

The HQ canary build and Wrangler dry run passed. Provider comparison verified
all version-70 plaintext variables, D1 identity and compatibility settings.
Verify secret names and handlers by provider readback after inactive upload.
The existing Apps Script `/exec` watchdog reported v13 and source
`39a8085b767455db8858e8618ed7c7af89cc7f7e`. The wallet candidate builds
from that source, changing only the engine bundle and preserving the existing
promotions bundle. Google project access is required to verify the numeric
rollback version and upload the candidate.

## Provider readback

On 2026-11-27, WORK D1 applied only 0017 as ledger entry 13. Both tables and
all four immutability triggers are present. Foreign-key check returned no
violations, and both tables are empty. Pre-migration bookmark
`00000175-00000000-00005130-2ef3d8a6789458a88f2d51187e7b5b7f`.

Cloudflare version 72 `5b677b3a-0e6e-407c-b2df-0df3f3478d01` is the
verified inactive successor to version 71. Provider readback matched all 30
version-70 bindings, runtime and handlers. Version 72 adds the pinned
wallet endpoint, the adjustment secret binding, and both Rewards gates
set to false. Version 70 remains at 100% in deployment
`1ba2e94e-5562-41e5-9843-bfdc9a5d9d63`.

Owner clasp sign-in succeeded and the Owner confirmed the WORK Script
Properties with adjustment execution disabled. The existing deployment
now serves numeric version 7 from `6a5b50a5`. Authenticated readback
confirmed version 6 remains available for rollback. The v7 engine matched
the pinned artifact and the promotions file and manifest matched v6.
The public watchdog returned v13 and `6a5b50a5`, with infrastructure,
sweep and promotions healthy.

Owner-approved inactive version 73 `a2d9415f-0b21-4d9b-8772-f427b1a50782`
differs from version 72 only by `JILL_WORK_HQ_REWARD_JOURNAL_ENABLED=true`.
Provider readback matched the other 33 bindings, script etag, handlers,
and runtime. Version 70 remains at 100%. HQ apply and Apps Script
adjustment execution remain disabled.

Owner-approved deployment `f473a28b-c58e-4ff6-97f0-c89a476f37e5` serves
version 73 at 100%, with version 70 `21abf474-95bf-4b0c-8d9f-b75ca2bc9924`
at 0% for immediate rollback. Public health confirmed v73 and WORK
database readiness. Signed acceptance requires the Owner Shopify session
to record and reload a test intent and confirm an unchanged balance.
D1 verification checks that the test intent has no application receipt.

After signed acceptance, request approval to upload the inactive
wallet-execution candidate rebased on v74. Its sole change is
`JILL_WORK_HQ_REWARD_APPLY_ENABLED=true`. Local package
`.worktrees/work-hq-wallet-v74-execution`, dist manifest SHA-256
`c32ca20dee4864a8766585d06900d670b198a1307c3945e187320c6e2de3ca5b`.
The manifest diff changes only Wrangler configuration and the dry run
passed. Read back the exact new version, inherited secrets and unchanged
traffic. Subsequent execution approval must pin the new ID at 100%,
retain v74 at 0%, and explicitly authorize enabling
`JILL_WORK_REWARD_ADJUSTMENTS_ENABLED` on Apps Script v7. Verify on a
designated WORK test customer. Roll back by disabling Apps Script execution
and restoring v74 at 100%. Retain Apps Script v6 for code rollback.

## Database procedure used

Stage only `services/jill-order-desk/reward-proposals/0017_work_reward_adjustment_journal.sql`.
Its SHA-256 is `e71c4ab6fda04bce7e2b8ff83626736462e644a883a8c3dd17db33a817b5afe4`.
Use an isolated Wrangler release config whose migrations directory contains
only that file and whose D1 binding, database ID and migration ledger match
WORK. Confirm 0010–0016 are recorded, 0017 is absent, and neither
`jill_work_reward_adjustments` nor `jill_work_reward_adjustment_applications`
exists. Read-only preflight on 2026-11-27 confirmed these conditions.
Capture a fresh pre-migration D1 bookmark. List pending migrations before
running the approved apply.

```sh
wrangler d1 migrations list jill-order-desk-work --remote --config "$REWARDS_RELEASE_CONFIG"
wrangler d1 migrations apply jill-order-desk-work --remote --config "$REWARDS_RELEASE_CONFIG"
wrangler d1 migrations list jill-order-desk-work --remote --config "$REWARDS_RELEASE_CONFIG"
```

Read back both tables, uniqueness and foreign-key constraints, and the
immutability triggers. Preserve the journal and application receipts during
runtime rollback.

## Wallet and gate sequence

On the Owner machine, use the existing private, already-linked WORK
Rewards checkout. From its `.work-backend` directory, renew authorization
with `npx --yes @google/clasp@3.4.1 login` if needed. In the browser, choose
the Google account that owns the existing WORK project. Then run
`npx --yes @google/clasp@3.4.1 list-deployments` from the same directory.
The deployment ID below must appear with a numeric version. Verify the
project and wallet namespace in its private settings. Keep OAuth credentials
and Script Property values on that machine.

1. In the Owner's authenticated Google Apps Script project, read the current
   deployment and numeric version for
   `AKfycbz1_pPlDOTXWeCCKbc14NlSQ4WeerAMF6xP8FZIl9c0sOcegndVj_Ncl4rbz1h3OyQ`.
   Match the existing `/exec` watchdog to v13 and source `39a8085b`.
   Verify WORK Shopify identity and the existing wallet namespace privately.
   Build with `npm run rewards:work:backend:bundle` from the wallet pin and
   verify the three file hashes. In the already-linked WORK project, update
   only the two generated scripts and manifest, create a numbered version,
   and repoint the existing deployment to it. Verify watchdog source
   `6a5b50a5` before enabling any gate. Keep the old version number for rollback.
2. Provision a new high-entropy shared secret under
   `JILL_WORK_REWARD_ADJUSTMENT_SECRET` in the WORK Apps Script properties and
   inactive Worker version. Use a private, access-restricted JSON secret file
   for Wrangler and remove it after upload. Leave
   `JILL_WORK_REWARD_ADJUSTMENTS_ENABLED` false. No secrets belong in Git,
   release evidence, or chat.
3. With private Google access available, prepare the secret-bound inactive
   successor by uploading the same pinned HQ artifact from app-home with
   `wrangler versions upload --config dist/server/wrangler.json --secrets-file "$REWARDS_SECRET_FILE"`.
   Verify both Rewards gates are false, the pinned endpoint is present, all
   existing version-70 bindings and handlers are preserved, and version 70
   still serves 100%. Obtain separate approval before any traffic switch.
4. Enable the journal for an approved Owner session. Verify member lookup
   and recording without a wallet balance change. Obtain execution approval
   before enabling `JILL_WORK_HQ_REWARD_APPLY_ENABLED` and the WORK Apps
   Script property `JILL_WORK_REWARD_ADJUSTMENTS_ENABLED`.
5. On a designated WORK test member, verify a grant, deduction, compensating
   reversal, duplicate operation recovery and readback from Shopify. Confirm
   that the same operation changes the balance at most once. Recheck baseline
   purchase/refund behavior and issued coupon state.

To stop writes, turn off the Apps Script adjustment property and restore
approved HQ traffic to version 70 or its current approved successor. Keep
canonical wallet metadata and D1 receipts. If the Apps Script code must be
rolled back, repoint the same deployment to the recorded numeric version
and verify its watchdog SHA. Use signed compensating adjustments
for an incorrect applied entry. Flexible redemption remains gated.

## Next consolidated HQ development candidate

Source `31a75d3b1c9da4584d735bfd264038a7e614cd34`, local package
`.worktrees/work-hq-consolidated-31a75d3b`. The packaged dist manifest
SHA-256 is `fd087bc03e145d037d708e21728c01e307c5943f3c1245961937bc38fc0873ec`.
The package preserves the active version-73 plaintext bindings and adds
these flags true in the proposed configuration:

- `JILL_WORK_HQ_CONTACT_MESSAGE_ARCHIVE_ENABLED`
- `JILL_WORK_HQ_REWARD_CAMPAIGN_DRAFTS_ENABLED`
- `JILL_WORK_HQ_REWARD_CAMPAIGN_DISTRIBUTION_ENABLED`
- `JILL_WORK_HQ_REWARD_LEVELS_ENABLED`
- `JILL_WORK_HQ_REWARD_OFFERS_ENABLED`
- `JILL_WORK_HQ_REWARD_GIVEAWAYS_ENABLED`

Wallet application remains off. The migration set is as follows.

| Migration | SHA-256 |
| --- | --- |
| `0018_work_contact_custom_folders.sql` | `5974a3fc92942c81a86d7fc3345a4c8c9f95c412087c8a9130726a745046e95e` |
| `0019_work_contact_message_archive.sql` | `bb13c3299404d29972b43e0336999aa79dc5bc70a4133b69813ca11f255da385` |
| `0020_work_reward_campaign_drafts.sql` | `3ed2eb63fed38c99185d144796174ef39f188228d1ec87bd211d5983c90ab4e7` |
| `0021_work_reward_campaign_distribution.sql` | `770b2668f14e913f35cd595469eb6cc9a391e148269c99597ba3e6000b6a91ba` |
| `0022_work_reward_levels.sql` | `3af4578117fb89278e29678a6cdc402256a9066dcd45bb8ca53b2174c842f71c` |
| `0023_work_reward_giveaways.sql` | `d0c7b892f8b0244ec3e81a5d51cdbfe06f39691e153ea6514fdcfa53156a0423` |

The exact local SQL sequence passed integrity and foreign-key checks. The
Worker passed the inactive upload dry run. On 2026-11-28 provider readback
confirmed v73 at 100%, v70 at 0%, the D1 ledger through 0017, and precisely
0018–0023 pending from the isolated `wrangler-migrations.json` config.
Observed recovery bookmark `0000017b-00000000-00005131-7d83b447afd81d4162684bf8d9587186`.
All existing plaintext bindings match v73.

Scoped approval covers inactive upload of the pinned artifact, preserving
all v73 bindings and secrets with the six additions above, and applying
only 0018–0023 using the isolated config and listed hashes. Recheck provider
traffic and the pending list and take a fresh bookmark before execution.
Verify uploaded runtime and bindings, migration ledger and schema, and
unchanged traffic. Retain v73 for rollback. Leave the additive schema
and receipts in place during a runtime rollback. Traffic activation requires
its own approval after provider readback. Wallet application, giveaway
publication and prize execution are outside this scope.

## Consolidated provider readback

The approved artifact is inactive as version 74
`5996e440-2b68-488b-b3ea-4ff8b7b1df37`. Provider readback preserved all
34 v73 bindings, including inherited secrets, and matched runtime and
handlers. Exactly the six listed bindings were added. WORK D1 applied
0018–0023 as ledger entries 14–19. All 19 expected schema objects were
present and the foreign-key check returned no violations. The fresh
pre-migration bookmark is
`0000017e-00000000-00005131-ef7bcca791cc401a73903f26126812db`.

Owner-approved deployment `4b1a0d61-3c82-45ff-8739-c52b4cae2a32`
serves v74 `5996e440-2b68-488b-b3ea-4ff8b7b1df37` at 100% and retains v73
`a2d9415f-0b21-4d9b-8772-f427b1a50782` at 0%. Public health confirmed
the v74 runtime and database readiness. Rollback restores v73 traffic and
retains the additive schema. Wallet execution, giveaway publication and
prize execution stay disabled.

My JILL giveaway entry and participation history are source-only at
`ecd3d8c3`. The customer workflow uses the existing WORK gateway and
Customer Account session proof. Publication requires proposal 0024 and
separate HQ and gateway activation. The v74 artifact excludes this work.

Automatic drawing is source-only at `c4b31010`, gated by publication,
per-giveaway opt-in, proposal 0025, and an independently approved cron.

## Next combined giveaway and automation release

Source `d81e9b56e16f002440124fa5e94374880e52fc8f`, local HQ artifact
`.worktrees/work-hq-consolidated-d81e9b56`, dist manifest SHA-256
`57ff43bc58e7f2b5f5db9b40132e638f0f9bf3ed0d033fbc3b71aad8f04876e4`.
The build and inactive upload dry run passed. WORK remains on v74.
The isolated D1 pending list contains only:

| Proposal | SHA-256 |
| --- | --- |
| `0024_work_reward_giveaway_publication.sql` | `eb2bbbf51e246a0c2fed7f896f5c9f45d1b29861931f5397e41c13939851b684` |
| `0025_work_reward_giveaway_automatic_draw.sql` | `84108d358fdba80084468fd4c21173380d929cce602de1c49ebee0864020da3b` |
| `0026_work_reward_automation_history.sql` | `7b9d939cccc5d831e03c49e0ffc9ef887bfb9bc1c2ae9f6f19d02b8fe2cb41c3` |

The proposed HQ artifact keeps v74 flags and wallet application OFF,
and sets `JILL_WORK_REWARD_GIVEAWAY_PUBLICATION_ENABLED`,
`JILL_WORK_REWARD_GIVEAWAY_AUTOMATIC_DRAW_ENABLED`, and
`JILL_WORK_HQ_REWARD_AUTOMATION_HISTORY_ENABLED` to true. The only new
HQ handler is `scheduled`. The artifact carries no Cron Trigger. The
gateway requires its separately built, pinned successor, existing
`JILL_WORK_HQ_CONTACT_PRIVATE` named-entrypoint binding, existing rate
limiter, and the publication flag. Shopify needs a separately pinned My
JILL WORK extension build. Verify signed entry, isolated participation
history, and draft visibility before enabling the proposed five-minute
HQ cron. Individual giveaways require publication and automatic draw
opt-ins. Account extension and gateway provider/version readback remain
before a combined activation request. Wallet and prize execution remain
separate. Rollback restores the previous Worker and app versions and
preserves the additive schema and receipts.

### Paired gateway and My JILL staging

The WORK gateway serves version 20
`4937581a-7f2d-4749-96ca-1a20774295e1` at 100% under deployment
`3a66dfc7-23d9-4023-973f-821d35225b24`. It is also the latest uploaded
version. Provider script-content readback contained the 16 bundled
source modules with their original source content. The reconstructed
release candidate preserves those modules and adds only the guarded
giveaway route from `d81e9b56` to `handler.mjs`. This reconstruction
preserves the running gateway behavior, including the provider-only
differences from the development checkout. Cloudflare readback confirmed
workers.dev enabled and previews disabled.

Gateway package `.worktrees/work-giveaways-gateway-v20-recovered`:

- Original source manifest SHA-256 `450010a1850cf2348893c8de50b74570f6e2c0d1f4b2c47addb33951ddcf0844`.
- Built manifest SHA-256 `e4f3666384ab2ab24e3db7ef5af5514cf21ae8ecbcfb6bca6824118cf1f97c68`.
- `services/custom-order-cloudflare/wrangler.release.toml` SHA-256 `0f617cfc4b45f0bfb8e12787103a3f54b438f1d12053b49c9105cb725f3356b0`.
- Inactive upload dry run and bounded forwarding fixture passed. Preserve
  the existing twelve bindings, including three secret bindings, the
  existing limiter namespace and the named HQ service. Add only
  `JILL_WORK_REWARD_GIVEAWAY_PUBLICATION_ENABLED=true`. Keep gateway v20
  serving and retain it for rollback.

My JILL package `.worktrees/work-giveaways-my-jill-d81e9b56`:
local extension builds and manifests hash to
`8d6aa8c8ad970439fbb0c736c9cbd300ec919a2a1faca21d6717a4151825ff53`.
All three existing target/UID guards passed. The Shopify provider build
must use the exact linked WORK app `433779736577`, client
`f8e1ebdbae84490dc8ea5b133637e6c0`, and source `d81e9b56`.
A local build is not a Shopify app version. The Owner CLI authorization
is required to read the live app version, preserve its linked config
and pin its rollback version. Use the existing CLI and deploy with
`--no-release` after successful readback and explicit staging approval.

Proposed grouped staging approval, after the Shopify target and current
version have been read back:

1. Inactively upload only the pinned HQ and gateway artifacts. Preserve
   v74 HQ traffic and v20 gateway traffic.
2. Apply only proposals 0024–0026 to WORK D1
   `3f17c186-c794-4e00-8f20-017191373a19`, using the pinned SQL and a fresh
   recovery bookmark.
3. Upload an unreleased Shopify WORK app version for the pinned source
   using the linked WORK config, preserving existing scopes and app
   settings. Verify installed app rollback and all existing extension UIDs.

Request a separate combined activation after readback of the three new
provider IDs. The proposed cron remains a separate schedule change after
signed customer and merchant acceptance. Wallet and prize execution
remain disabled throughout this package.

### Authenticated Shopify staging pin

Authenticated Shopify CLI readback confirms JILL HQ — WORK app
`gid://shopify/App/433779736577`, client `f8e1ebdbae84490dc8ea5b133637e6c0`,
active version `jill-hq-work-9` (`gid://shopify/Version/1201397760001`)
with description “My JILL conversation layout”. This is the app rollback
pin. The linked configuration resolves to `jill-work.myshopify.com` and
matches a fresh provider-linked configuration field for field. The WORK
store installation `gid://shopify/AppInstallation/738058829959` comes
from the prior authenticated store connector receipt. This CLI readback
verifies the app and active app version but does not query the store
installation record directly.

Built the three existing extensions with Shopify CLI 4.9.5 and Shopify
UI Extensions 2026.7.4 from the isolated pinned source `d81e9b56`, using
the linked config unchanged. The native build is in
`.worktrees/work-shopify-staging-d81e9b56`. Its artifact manifest SHA-256
is `9a52c6fb8b8bb3f9748a2dce8bc791b23618fb85d1e5a36368bcbaf278ad7ffd`.
Linked config SHA-256 is
`1af833cba940afd639883944e84296c833377ffaf73d16e9f077fd313ef11d98`.

| Extension | UID |
| --- | --- |
| My JILL | `2f093e56-265e-4263-57fc-eb7b7a8a3f49ccd3b19a` |
| Coupons | `dfb3e6f0-162d-b114-19a1-d854706d0d45166f43aa` |
| JILL Settings | `923e30e6-dbf9-f48a-57a6-0dbd1ab57763f55ebbde` |

The exact combined staging request covers inactive HQ and gateway uploads
from the above manifests, D1 proposals 0024–0026 only, and this Shopify
unreleased upload from the verified staging directory:

```sh
shopify app deploy --config work --no-input --no-build --no-release --version work-giveaways-d81e9b56
```

Retain current traffic and `jill-hq-work-9`. Verify all new provider IDs
and unchanged allocations before any separate activation approval.

### Verified combined staging

- HQ v75 `606b17ae-f417-49b8-a765-2627ce0f86a4` is inactive.
  HQ v74 remains at 100%. All 40 existing bindings and runtime were
  preserved. Only the three planned flags and the scheduled handler
  were added.
- Gateway v21 `bae844d9-b7c4-4356-85f1-55c87095d655` is inactive.
  Gateway v20 remains at 100%. All 12 existing bindings, runtime, and
  handlers were preserved. Only the giveaway publication flag was added.
- Shopify `work-giveaways-d81e9b56`
  `gid://shopify/Version/1270351134721` is unreleased.
  `jill-hq-work-9` remains active. The upload used the checked linked
  configuration and the pinned native build for all three extensions.
- WORK D1 applied only proposals 0024–0026 at ledger entries 20–22.
  Four expected tables were read back and foreign-key checks passed.
  Fresh recovery bookmark
  `00000185-00000000-00005131-37c07b4522d35fe0f1326c1ba7cb7ea0`.

Before coordinated activation, refresh the store-side authenticated
installation record for `gid://shopify/AppInstallation/738058829959`.
The Dev CLI readback proves the app and versions, and the signed store
readback is separate. Cron and financial execution remain separately
gated. Prize claims source at `d0ac99f7) and proposal 0027 are outside
these staged versions.

### Coordinated activation scope pending signed store readback

After refreshing the WORK store installation, request the exact split:
HQ v75 `606b17ae-f417-49b8-a765-2627ce0f86a4` at 100%, retain v74
`5996e440-2b68-488b-b3ea-4ff8b7b1df37` at 0%; gateway v21
`bae844d9-b7c4-4356-85f1-55c87095d655` at 100%, retain v20
`4937581a-7f2d-4749-96ca-1a20774295e1` at 0%; release Shopify
`work-giveaways-d81e9b56` `gid://shopify/Version/1270351134721`, retaining
`jill-hq-work-9` `gid://shopify/Version/1201397760001` for rollback.
Keep cron and financial execution disabled. 0024–0026 are already applied.

The current tool workspace does not expose the existing Shopify store
connector or an authenticated Shopify Owner session. The 2026-10-19
installation record remains historical. D1 readback found zero intents
and zero application receipts for the signed journal acceptance marker.
Signed store and journal verification are pending.

### Subsequent prize release inputs

Source `1cf65afed190b411afc5288afad22dc8338541bf` adds Shopify
product fulfillment verification for an existing order created after
a winning customer claimed the prize. It records one immutable receipt
and shows fulfillment in My JILL. The workflow does not create or ship
an order. The exact local migration sequence passed SQLite checks
through 0029. None of these proposals belong to the staged trio.

| Proposal | SHA-256 |
| --- | --- |
| `0027_work_reward_giveaway_claim.sql` | `05b1d03d56fa472109bdb50f496661bd9270184c6c13a84de3fcbe36114e95a5` |
| `0028_work_reward_giveaway_point_awards.sql` | `e536414bc52d3e813e684529a93b613cbc3eef5dfd2075272b8ea6ad8e30de89` |
| `0029_work_reward_giveaway_product_receipts.sql` | `e6ae9ced18e182c7643719a87d2abb94c2f402739f96003c5fa79f83b9b302a2` |

Independent flags are `JILL_WORK_REWARD_GIVEAWAY_CLAIMS_ENABLED`,
`JILL_WORK_REWARD_GIVEAWAY_POINT_AWARDS_ENABLED`, and
`JILL_WORK_REWARD_GIVEAWAY_PRODUCT_RECEIPTS_ENABLED`. The product
receipt read requires signed Shopify `read_orders` and `read_customers`
access. Wallet execution requires separate approval.

### Rewards access repair candidate

WORK D1 has the correct Owner authority row and an unexpired SDK session
keyed to the bound Owner. The linked Shopify config requests customer
read and write. This is metadata evidence, separate from the exact
denied browser session and the app installation's current granted scopes.

The v74 permission implementation required a literal `read_customers`
entry for both Rewards journal actions. Shopify SDK scope semantics
recognize corresponding write scope as having read access. The repair
accepts verified online Admin `write_customers` for this customer-read
requirement and retains the Owner, shop, online identity, and permission
checks. Rewards also displays the specific denial and a Settings link.
Signed Settings readback is needed to confirm which failure affected
the browser session.

A v74-based repair is pinned at `95a6bf135d849b21ef8df1dbd2e030921d23529f`,
local package `.worktrees/work-hq-rewards-access-95a6bf13`, dist manifest
SHA-256 `4ffa6ac7c67327d987747c8d8e1bffd1dc6ed45de261b603999374985936b236`.
It preserves v74 configuration and needs no migration. Authorization
fixtures, mobile/desktop Chromium, typecheck, build and dry run passed.
The combined development branch contains the same repair at `c2f1f62e`.
Staged v75 remains unchanged and does not include this repair. Keep the
repair in the next HQ traffic candidate.
