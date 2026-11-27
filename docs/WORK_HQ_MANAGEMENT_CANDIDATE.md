# Consolidated HQ management candidate

Owner-approved staging and activation are complete. Independent readback
verified the 26 original bindings, four additions, handlers and runtime.
The five migrations are ledger entries 8–12, with all expected tables and
Request revision/placement columns present. The pre-migration D1 bookmark
is `00000170-00000000-00005130-c9b260c7c00450bc06d37a6932505340`.
Post-migration health confirmed version 69 at 100% under deployment
`59a9fffc-c5de-4bf0-957c-e9a2ec80db60`.

Cloudflare deployment `1ba2e94e-5562-41e5-9843-bfdc9a5d9d63` serves
version 70 `21abf474-95bf-4b0c-8d9f-b75ca2bc9924` at 100% and retains
version 69 `2d184f97-0f10-4f7e-a385-0ce96c091d62` at 0%. Public health
reported WORK and database ready. Signed acceptance awaits the Owner’s
Shopify session.

The locally built WORK candidate is commit
`ab2433d411b456604683913c6bd5cc1d531c59e2` on
`jill/work-hq-management-integrated`. The sorted relative-path SHA-256
manifest of `services/jill-order-desk/app-home/dist` hashes to
`4895041d40fcfa034266de11ca55136637aa25b7f4b02f72724ac4bb073bfbbc`.
The canary build uses `JILL_BUILD_TARGET=canary npm run build` from the
app-home package. Typecheck, focused SQLite/Chromium and Wrangler dry run
passed. Scope is the functionality recorded in project state.

Target Worker `jill-order-desk-canary-work` and existing D1
`3f17c186-c794-4e00-8f20-017191373a19`. Retain approved running version 69
`2d184f97-0f10-4f7e-a385-0ce96c091d62` as immediate rollback. Independently
read deployment allocation, bindings and database schema before staging.

Stage exactly these files from `services/jill-order-desk/archive-proposals`
in an isolated, two-phase release. Confirm the remote history contains
0010 and 0011 and none of these five names, then confirm the pending list
before applying the approved batch.

| File | SHA-256 |
| --- | --- |
| `0012_work_request_trash.sql` | `08ec9ca3ffee88defe6c1b02eee1d794144e7e781a8075646eaf131698d41aff` |
| `0013_work_conversation_archive.sql` | `ccc937df9d6ab2beb2ae9837219feede8236e23fd5a5efd5ccda21ce3752a427` |
| `0014_work_contact_archive.sql` | `d599cd0beb3404cba01874af6026c73835cd280dcd1895c87d15f366b2d43b5c` |
| `0015_work_request_folders.sql` | `14e78c14f092be4093259f9df519cb730d4073c6e0607a39f22b5c07d141a53c` |
| `0016_work_message_archive.sql` | `345d56ab178176bb4a6965419eab047116d1e9ffa516e6db19f0f45520764580` |

The inactive version must preserve all version-69 bindings and settings.
Keep `JILL_WORK_HQ_ARCHIVE_ENABLED=true`, and enable only these additions
for the consolidated workflow:

- `JILL_WORK_CONTACT_STATUS_ENABLED=true`
- `JILL_WORK_HQ_CONTACT_ORGANIZATION_ENABLED=true`
- `JILL_WORK_HQ_CONVERSATION_ARCHIVE_ENABLED=true`
- `JILL_WORK_HQ_MESSAGE_ARCHIVE_ENABLED=true`

Verify the inactive version ID and the exact binding diff before approval
to move traffic. Capture a D1 recovery bookmark before migration. Read back
the five migrations and schema before activation. Run signed Requests,
Contact and Messages acceptance after authorized activation. If rollback
is required, restore version 69 to 100% after confirming the expected
allocation. Preserve additive schema and management receipts.

Rewards is a separate release lane. Its journal proposal is numbered 0017
and is outside this approved management migration batch.
