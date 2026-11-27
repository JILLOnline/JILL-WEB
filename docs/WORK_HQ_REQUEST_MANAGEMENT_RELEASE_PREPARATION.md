# WORK HQ Requests release preparation

This runbook is pending source recovery and exact artifact approval.

## Recovery and baseline

The [provider receipt](evidence/work-hq-management-provider-readback-20261127.json)
pins account `1cae999d55b9df68a81ad876fb040e60`, Worker
`jill-order-desk-canary-work`, and deployment
`aa6aacb9-1799-4909-b7eb-e46237b6069a`. Version 67
`fa3f402d-3366-4d89-929e-df469a8c02d8` carried 100% traffic and is the
immediate rollback artifact. Version 66
`8371dca1-09e8-4ce0-9cf0-7a51149cca1d` carried 0%.

The local primary repository, nested clones and sibling worktrees did not
resolve `567a9e4`. Advertised GitHub refs did not identify it and the receipt
records a failed GitHub commit lookup. The visible local build files did not
establish a version-67 mapping. Recover the November 26 deployment checkout
or a reproducible build manifest from the uploader. Require the full commit,
any local source delta, lockfile and build invocation, server module and
static asset inventories, and the upload record tying them to version 67.
The short tag and ETag alone cannot certify that mapping.

### Uploaded content recovery

A read-only GET to `/workers/scripts/jill-order-desk-canary-work/content/v2`
returned 4,321,669 characters of multipart content. The deployment read
immediately before and after returned the same 100/0 allocation, and the
version list put version 67 first. The endpoint accepts a script name and
has no version selector. These observations associate the content with
version 67 operationally. The response did not provide an independently
verified version ID for the downloaded bytes.

The upload includes `index.js`, `assets/worker-entry-d7oPSXW9.js` and
`assets/server-build-CWS76lEa.js`, with a map for each. The two substantive
maps embed 26 and 319 source entries respectively. The server bundle
references hashed client JS and CSS, including Contact navigation and
notifications. The embedded Requests route lacks the page-selection
control and the archive store lacks the independent management revision.

Hashed 132 non-dependency source entries without logging their contents.
The best match in the primary checkout and nested checkout comparison
was 80 exact hashes among 115 resolved paths. The generated module
filenames did not match files found under the workspace or temporary
directories. This is enough source material to pursue a reconstruction.
It does not establish the original Git tree, build configuration, lockfile,
or a complete static asset package. A reconstruction needs an explicit
overlay of the recovered source entries, a resolved asset and build-input
inventory, and comparison of signed behavior against version 67 before
it can serve as a replacement candidate.

Once verified, apply the narrow Requests delta through
`3b4a8ff81144f25763121e4b8fa1e30259e42f76` to that baseline. Compare the
server exports (default fetch and JillContactPrivate fetch), asset manifest,
asset routing, compatibility settings and all 25 existing bindings with the
receipt and recovered build. Add only `JILL_WORK_HQ_ARCHIVE_ENABLED=true`
as the intended runtime configuration delta. Recheck secrets by binding
identity, and preserve existing route and trigger configuration. Record the
combined commit, build checksums, local regressions, dry run and uploaded
version ID before approval to move traffic.

## D1 migration

Target `jill-order-desk-work`, UUID
`3f17c186-c794-4e00-8f20-017191373a19`. The receipt records 0001–0005 and
absence of both archive tables and their index. Refresh those checks and
the deployment allocation immediately before an approved operation. Capture
the database recovery point. Stop and reconcile if the schema or migration
ledger differs, including after an uncertain acknowledgment.

Stage only these unchanged files in a dedicated migrations directory:

| Order | File | SHA-256 |
| --- | --- | --- |
| 1 | `0010_work_request_soft_archive.sql` | `e5b856b53b88fbe7ca6292de1d723979d21af275af2a82119f3523f0287951ba` |
| 2 | `0011_work_request_management_revision.sql` | `0d69c4205e921192ca827251ab2dc366f18eb6605f76b04df4d7ff43b311c9f5` |

Use a dedicated `archive-migrations.jsonc` with the account above, the
existing D1 UUID, binding `JILL_ORDER_DESK_WORK_DB`, database name and
`migrations_dir` pointing at the two-file directory. With locally pinned
Wrangler, run the listing first. After exact approval and confirmation that
the list contains precisely those two pending files in order, apply them:

```sh
npx --no-install wrangler d1 migrations list JILL_ORDER_DESK_WORK_DB --remote --config archive-migrations.jsonc
npx --no-install wrangler d1 migrations apply JILL_ORDER_DESK_WORK_DB --remote --config archive-migrations.jsonc
```

Read back both history entries, tables, index and revision columns before
activation. The actual SQLite command fixture passed again using both pinned
files. The additions create archive-only tables, index and columns. They
preserve prior tables and rows. Verify on the recovered baseline that its
signed reads and existing actions remain compatible with the additive schema.

## Activation and rollback

After staging the composed candidate with the verified generated config and
reading back the new version, seek approval naming its version ID, checksum,
target, schema plan and rollback allocation. On approval, use
`wrangler versions deploy` with the candidate at 100% and version 67 at 0%,
using the verified WORK config. Read back the deployment and exercise signed
individual and bulk Archive → reload → Restore → reload and original-operation
retry with marked QA requests. Confirm the existing HQ and Contact paths.

If rollback is approved and the candidate allocation is still current, use
`wrangler rollback fa3f402d-3366-4d89-929e-df469a8c02d8 --name jill-order-desk-canary-work`
with the verified WORK account/config. Verify the restored version at 100%
and its signed read behavior. Leave the additive archive schema and receipts
in place. A Worker rollback changes traffic, while D1 effects require a
separate recovery decision.

In parallel, the Owner connects Shopify CLI using
`npm run rewards:work:link` and verifies app `433779736577` on
`jill-work.myshopify.com`. Version-67 source and upload correspondence is
still required before the artifact and activation approval can be finalized.
