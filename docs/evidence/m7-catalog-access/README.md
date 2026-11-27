# M7 HQ Catalog — source access correction

Base: a41585cb, isolated branch jill/m7-catalog-read-20261116. Authority: https://github.com/JILLOnline/JILL-WEB/issues/199 . No runtime acceptance claimed.

Paging/search inspection found no first-page-only filter: WORK_CATALOG_QUERY sends after and title search to Shopify, handleWorkCatalogRead returns the native cursor, and the existing Next link retains q. Existing passing evidence is reused from ../m1-requests-layout-20261114/logs/test-work-hq-shopify-catalog-browser.json; its actual variables/page-two assertions and source query remain unchanged. No GraphQL/schema or UI change.

The proven gap was in-flight revocation: authorization was checked only before Shopify. The canonical read owner now repeats existing merchant authorization after both upstream awaits/projection, requires the same staff ID and Owner role, and returns sanitized 403/no records if access changed. No policy/grant expansion: current contract remains Owner plus per-feed online Shopify scopes. Owner authority is not an ordinary staff grant, so revoking a staff grant cannot manufacture or remove verified store ownership.

Focused check: `node scripts/test-work-catalog-access.mjs` PASS first run (focused.json). Covers products/collections/inventory/locations, revocation/expiry/scope/owner/principal/authority loss during GraphQL or response-body resolution, active/revoked administrator/order_manager/production/viewer denial, Owner allowance, page-two identity and disabled zero-provider reads. All SDK calls are local mocks; no writes or real provider requests. git diff --check PASS. No unrelated test, native D1, build, visual or screenshot cycle.

Exact changed files:
- services/jill-order-desk/work-catalog-read.mjs
- scripts/test-work-catalog-access.mjs
- docs/DOMAIN_OWNERSHIP.md
- docs/LOCAL_SOURCE_INTEGRATION_PLAN.md
- docs/evidence/m7-catalog-access/README.md
- docs/evidence/m7-catalog-access/focused.json

SOURCE READY access correction only. Actual WORK Owner/staff acceptance remains HOLD; future staff permissions require an approved capability matrix and are not silently enabled. WORK commissioning and 0003 HOLD. Existing Contact/booking/provider/autopay/financial execution OFF, confirmed-only calendar and Rewards protections retained. No active migrations, merges, pushes, deployments, customer communications or LIVE/KEEP actions.
