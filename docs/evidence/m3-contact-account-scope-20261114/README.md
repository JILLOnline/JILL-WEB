# Contact verified-account lifecycle — SOURCE READY

Baseline: d819fed6cdf61ad807f2d26afaffcd305f6b7108. Branch: jill/m3-contact-account-scope-20261114.

Reused the existing canonical Customer Account query transport. Restored its historical scoped-summary export and pure account-scope reducer; isolated useAccountScope observes the established navigation/visibility re-verification lifecycle. Current ConnectedHub/AccountHub/routes and all existing summary/Rewards query methods remain unchanged. No new authentication/session store, credentials, JWT parser, backend or Rewards logic.

Contact's one draft owner is keyed by the Shopify-verified principal. Checking hides screens and aborts the previous UI request/token lease; only verified same-account completion can recover immutable pending receipts. A different principal destroys that state before its data appears. Missing/invalid native identity, native query failure, failed token acquisition and Contact HTTP 401 clear the scope. Every old continuation is abort/generation fenced, so even A→B→A cannot revive the first A session or acquire B's token for an old A operation. The existing signed backend remains the authorization authority.

Focused composition test PASS: A→B and B→A draft purge, sign-out with stale controls, expired native query/token/Contact authorization, pending POST/thread/native-principal races, same-owner uncertain-op recovery, exact retry/ACK/readback, OFF and independent gates. Three affected guards ran once and passed: existing public account summary behavior, Contact receipt ledger and hub architecture. Tests use actual Preact screens with synthetic native query/token/network boundaries; no real authenticated WORK acceptance. No screenshots, live writes or broad suites/builds.

The composition harness first needed sequential effect-stage draining, then the platform custom-field value property modeled in its test DOM. Both intermediate results are preserved; assertions were retained. Final lifecycle-test.json is PASS. Existing unrelated passing evidence is reused. Whitespace-only EOF housekeeping followed the checks; no behavioral change or rerun required.

Source dependencies: closed for this isolated default-OFF Contact package. Mark SOURCE READY; do not add the ninth route or enable runtime flags. M0 runtime, installed signed Owner/A/B/guest acceptance and the 0003 migration boundary remain separately HOLD. Rewards Levels stays deferred; v13 protected.

Engineering moves to M4 Quote Studio: customer preview totals currently spread unvalidated extra fields. Whitelist the validated public monetary fields, add a focused privacy regression and retain existing pricing/ownership/commerce gates. No continuing Contact audit is needed absent a new demonstrated defect. No merge, push, deployment, publication, migration or LIVE/KEEP operation.
