# JILL Theme Core Domain Ownership

This registry answers one question: **where does this behavior belong?**

| Domain | Canonical owner | May consume | Must never own |
| --- | --- | --- | --- |
| Global design tokens / reset / typography / motion vocabulary | `theme/assets/jill-foundation.css.liquid` | Theme settings | component/page exceptions |
| Buttons, fields, pills, cards, notices, shared states | `theme/assets/jill-ui.css` + matching `theme/snippets/ui-*` | Foundation tokens | page/business rules |
| Canonical quantity stepper markup, presentation and interaction | `theme/snippets/ui-quantity.liquid` + `.jill-quantity` in `theme/assets/jill-ui.css` + `theme/assets/jill-quantity.js` | semantic label/min/max/step/disabled constraints from the consuming domain | Shopify commerce quantity truth, customization-unit multiplication, Product Options/Personalization allocation arithmetic, page-specific stepper markup |
| Canonical quantity stepper tests | `scripts/test-quantity.mjs` | `JILLQuantity` public API, canonical quantity markup and Product Options renderer boundary | commerce or allocation business logic |
| Header/footer/page/product/collection/cart composition | `theme/assets/jill-storefront.css` + matching section | UI primitives | duplicated primitives |
| Merchant global visual controls | `theme/config/settings_schema.json` | Design tokens | per-section one-off styling |
| Page composition | `theme/templates/*.json` | Sections | CSS, JS, business logic |
| Merchant-editable content units | `theme/blocks/*.liquid` | Internal snippets | duplicate primitive markup |
| Internal reusable markup | `theme/snippets/*.liquid` | Shopify objects/settings | independent merchant configuration |
| Product capability profile shape | `contracts/product-capability-profile.schema.json` | feature contract semantics, including optional `customizationUnits` configuration | runtime state, merchant storage, product-title/count inference |
| JILL merchant catalog capability configuration | `merchant/jill-catalog-capabilities.mjs` | audited Shopify product IDs/handles, Product Capability Profile contract | sellable-theme defaults, Shopify-native variant duplication, browser product-family branching |
| Shopify product capability adapter | `theme/sections/main-product.liquid` reads the initial `custom.jill_product_capabilities` JSON metafield | Shopify product metafields and normalized capability schema | capability resolution, collection-name/product-family branching, a second active capability authority |
| Product capability resolution | `theme/assets/jill-product-capabilities.js` | normalized Product Capability Profile input | Shopify storage details, collection-name/product-family branches, form state; owns the canonical default of one customization unit per merchandise quantity when no multiplier is configured |
| Product capability resolver behavioral tests | `scripts/test-product-capabilities.mjs` | resolver public API and capability contract invariants | storefront rendering or Shopify storage integration |
| Universal browser state vocabulary, field validation and stage progression | `theme/assets/jill-form-engine.js` | Product Capability field contracts, normalized form values, declarative stage dependencies | product-specific validators, DOM-derived truth, separate product/custom-order cascade engines |
| Universal form engine behavioral tests | `scripts/test-form-engine.mjs` | `jill-form-engine.js` public API | storefront implementation or business-specific behavior |
| Product behavior | `theme/assets/jill-product.js` | Shopify product DOM/contracts, capability resolver, universal form engine, Product Options state, shared primitives | duplicated validation rules, privileged business truth, Product Options state/allocation rules, personalization internals |
| Product-page Product Options rendering/controller | `theme/assets/jill-product.js` + the single allocation mount emitted by `theme/snippets/product-capability-fields.liquid` | canonical `JILLProductOptions` state, resolved capability fields, Shopify quantity input, canonical UI classes and quantity stepper | Product Options state/reconciliation rules, a second validator, product-family branching, DOM-derived business truth, a second quantity-control markup owner |
| Product discovery card | `theme/snippets/product-card.liquid` | Shopify/remote product Liquid objects, localization, optional catalog summary presentation | Add to Cart forms, product customization validation, collection/search/catalog business rules |
| Catalog Hub discovery/composition | `theme/sections/main-catalog-hub.liquid` + `theme/snippets/catalog-product-summary.liquid` + `theme/assets/jill-catalog.js` | Shopify collections/products/native variants, Product Card, canonical capability metafield, product-page capability projection metadata, configured Custom Order URL | product configuration/purchase state, Shopify price authority, product-family branches, fake reviews, a second capability owner |
| Catalog outer-panel floral presentation | `theme/assets/jill-catalog-disclosure.css` + `theme/assets/jill-botanical-field.svg` | foundation-owned logo palette and SVG background token; existing isolated outer-panel stacking | description-bubble decoration, product-card layout, form styles or behavior |
| Catalog Hub behavioral guard | `scripts/test-catalog-hub.mjs` | Catalog Hub section/runtime/summary/Product Card and Custom Order handoff hooks | product-family-specific catalog engines or purchase validation |
| Collection discovery | `theme/sections/main-collection.liquid` | Liquid `collection.products`, Product Card, canonical pagination/UI primitives | Catalog Hub composition, product purchase logic, API-backed product duplication, separate product-card markup |
| Storefront search discovery | `theme/sections/main-search.liquid` | Liquid `search.results`, Product Card, canonical pagination/UI primitives | product purchase logic, client-side search truth, separate product-card markup |
| Discovery pagination | `theme/snippets/pagination.liquid` | Shopify `paginate` object | collection/search business rules |
| Native cart rendering/mutation boundary | `theme/sections/main-cart.liquid` + Shopify cart routes/form contract | `cart`, `line_item`, canonical UI primitives | product/customization business logic, parallel cart database, unnecessary AJAX owner |
| Cart enhancement behavior | `theme/assets/jill-cart.js` only if a future certified interaction requirement genuinely needs JavaScript | Shopify cart routes and native cart DOM | replacing Shopify cart truth or duplicating native form behavior |
| Product customization engine | `theme/assets/jill-customization.js` when introduced | product capabilities, universal form engine | duplicated per-product-family engines |
| Product Options state, allocation, reconciliation and normalized payload | `theme/assets/jill-product-options.js` | product capabilities, Shopify merchandise quantity, resolver-owned customization-unit multiplier/default, universal form engine | collection-specific option implementations, product-title/count inference, a second units-per-quantity rule, personalization state, DOM-derived truth |
| Product Options behavioral tests | `scripts/test-product-options.mjs` | `jill-product-options.js`, capability resolver and universal form engine public APIs | storefront rendering, product-family-specific test engines |
| Personalization state/allocation and normalized payload | `theme/assets/jill-personalization.js` | product capabilities, Shopify merchandise quantity, resolver-owned customization-unit multiplier/default, universal form engine | product quantity mutation, product-title/count inference, a second units-per-quantity rule, Product Options state, DOM-derived truth |
| Personalization behavioral tests | `scripts/test-personalization.mjs` | `jill-personalization.js`, capability resolver and universal form engine public APIs | page-specific personalization engines or commerce quantity mutation |
| Shopify native-variant allocation state/reconciliation | `theme/assets/jill-variant-allocation.js` | Shopify variant IDs/titles/availability, canonical merchandise quantity, stable product item identity | size/color/product-family parsing, price authority, Product Options state, personalization state, DOM-derived business truth |
| Native-variant allocation behavioral tests | `scripts/test-variant-allocation.mjs` | `JILLVariantAllocation` public API | Custom Order rendering, product-family-specific variant rules, Shopify price ownership |
| Reference/file upload browser adapter | one upload adapter owner when introduced | configured file constraints, backend/storage transport | independent upload systems per form |
| Custom Order catalog/composition | `theme/sections/main-custom-order.liquid` + `theme/templates/page.custom-order.json` | Shopify `collections['all']`, native Shopify variants, the canonical product capability metafield, shared product-form markup/primitives | copied product-family rules, copied Product Options/personalization engines, live-form mutation |
| Custom-order browser flow | `theme/assets/jill-custom-order.js` | the shared product runtime, capability resolver, native-variant allocation engine/payload, Product Options payload, personalization engine/payload, Custom Order transport contract, optional catalog product intent | a second product validator, product-family branching, a second quantity/allocation engine, backend persistence |
| Custom-order shared-engine integration guard | `scripts/test-custom-order-integration.mjs` | Custom Order section/runtime and shared customization/variant owner hooks | Custom Order business behavior duplication |
| Custom-order API transport contract | `contracts/custom-order-api.schema.json` | Custom Order feature contract and normalized browser state | backend implementation details or rewards data |
| Custom-order API contract guard | `scripts/check-custom-order-contract.mjs` | Custom Order API schema | theme or rewards validation |
| Backend execution architecture | `docs/FUNCTIONAL_ARCHITECTURE.md` | feature contracts/platform boundaries | feature-specific business rules |
| JILL merchant staff identity | `backend/jill-merchant-auth.mjs` | Trusted Shopify `authenticate.admin` online session only, WORK app and shop | customer account JWT, storefront app proxy, browser-supplied identity, OAuth code duplication |
| JILL merchant operation/role policy | `backend/jill-merchant-policy.mjs` | Verified online staff identity, Shopify online scopes, one JILL grant registry | storefront UI, Google operator email, unverified session claims |
| Owner online access evidence | Existing `services/jill-order-desk/admin-home.mjs` via `app.access.tsx` | Verified SDK session, existing D1 Owner and merchant policy; no tokens or customer data | Browser identity, app-installation scopes substituted for online staff, grant mutation |
| Shared HQ visual theme | `services/jill-order-desk/app-home/app/styles/hq-theme.css` via authenticated `app.tsx`; existing screen CSS owns compositions | Shared palette, density, control sizing, focus and documented full-width page layout | Loaders/actions, permissions, request state, new navigation/business features, Shopify shadow-DOM overrides |
| WORK HQ visual theme release | `scripts/release-work-hq-visual-theme-owner.mjs` with `check-work-hq-visual-only.mjs` | Shared existing manifest/metadata/receipt helpers, exact current WORK baseline, preserved bindings and independent runtime read-back | Behavior/authority changes, spent receipt reuse, secret rotation, schema/billing/LIVE changes |
| WORK HQ connected-read release | `scripts/stage-work-hq-connected-read-owner.mjs` + `scripts/release-work-hq-connected-read-owner.mjs` | Canonical metadata/manifest checks, exact uploaded candidate and source/package receipt, one-use activation/owned restoration, independent runtime GET | Re-upload, repeated deployment, newer-allocation overwrite, gateway/LIVE operations, secrets rotation, billing, migrations or customer writes |
| JILL Shopify Admin App Home read gate | `services/jill-order-desk/admin-home.mjs` | Authenticated Shopify SDK online session, sole D1 merchant grant adapter | own OAuth/JWT verification, any public API, customer-account auth, production mutations |
| JILL merchant D1 registry adapter | `services/jill-order-desk/merchant-access.mjs` + `migrations/0001_staff_authority.sql` | WORK-only bound owner ID, staff grants and append-only audit | Shopify payment/Order truth, Google production events, customer authentication |
| Backend HTTP routing | one web-app router/entry owner when extracted | command/query/event handlers | business logic for individual domains |
| Backend boundary validation | one backend validation utility owner when extracted | request schemas/domain rules | browser-only presentation validation |
| Privileged Shopify API transport | one backend Shopify client owner when extracted | credentials, Shopify Admin API | rewards/custom-order business rules |
| Custom-order persistence/workflow | backend custom-order authority; target `custom-order.gs` when extracted | validated request, notification/customer adapters | rewards accounting or storefront rendering |
| Custom-order customer/notification integration | custom-order domain adapter or shared integration only when genuinely reused | persisted custom-order state | primary submission ownership |
| Backend upload persistence/metadata | one storage-provider adapter when introduced | authenticated/validated upload request | product/custom-order-specific rendering |
| Backend command idempotency | command's canonical domain owner | operation identity, persistence state | UI-only click guards as business integrity |
| Backend event/webhook reconciliation | event's canonical domain owner | verified Shopify/source event, authoritative platform data | trusting event delivery as sole correctness layer |
| Backend operational health | each privileged domain's health contract + shared transport only when generic | version/infrastructure/reconciliation state | secrets or customer private data |
| Rewards backend deployment/provenance | `.github/workflows/deploy-rewards-backend.yml` + `JILL_REWARDS_BUILD_SHA` runtime marker | canonical Git source, existing Apps Script project/deployment, Rewards guards | manual editor changes as a competing source, creating a second production web-app deployment, unverifiable runtime source |
| Rewards WORK Customer Account preview target guard | `scripts/verify-rewards-work-target.mjs` + `package.json` WORK commands | Shopify CLI-linked local `shopify.app.work.toml`, verified WORK app Client ID and development store domain | reusing LIVE app credentials, running preview against LIVE, a second Rewards implementation, privileged coupon creation |
| SEO/meta/structured data | canonical SEO snippets | Shopify objects/settings | page-local duplicated metadata systems |
| Localization strings | `theme/locales/*` | canonical translation keys | hard-coded duplicated merchant/customer strings |
| Theme Editor lifecycle integration | feature owner requiring lifecycle support | Shopify section events | global reinitialization observers |
| Public Storewide promotion mirror | `backend/google-apps-script/JILL_Public_Promotions.gs` | active Shopify code discounts, paginated public-offer discovery, Shop metafield `jill_promotions.active_public_codes`, snapshot freshness, scheduled trigger health | personal Rewards coupons/accounting, subscriber/segment/customer-targeted codes, hard-coded campaign codes in Customer Account UI |
| Rewards accounting/integrity | backend/rewards authority | Shopify/admin data | storefront presentation files |
| Rewards customer state derivation | `shared/rewards.mjs` | backend response + `rewards.config.json` parity contract | reward accounting, extension-specific presentation ownership |
| Customer Account discount-to-cart URL | `shared/rewards.mjs` exported `discountCartUrl` | Shopify native `/discount/{code}?redirect=/cart` route, store origin and percent-encoded code | custom cart databases, assumed session-only expiration, separate Dashboard/Coupons link builders |
| Rewards Shopify discount adapter | rewards backend adapter/transport owner | privileged Shopify client | UI state ownership |
| My JILL full-page hub entrypoint and shell | `extensions/jill-account-dashboard/shopify.extension.toml` + `src/Dashboard.jsx` (thin entrypoint after migration) + `src/hub/AccountHub.jsx` (on introduction) | Shopify new Customer Accounts, navigation modules, normalized data | Rewards financial truth, native orders/profile/checkout, a second independently registered full-page target |
| My JILL internal navigation | `extensions/jill-account-dashboard/src/hub/routes.mjs` (create on first routed shell) | supported `extension://` and native Shopify account destinations | multiple route registries, hard-coded account page UUIDs, duplicate page targets |
| Customer Account authenticated API transport | `shared/customer-account-api.mjs` (create on first extraction) | Customer Account GraphQL reads and CAS-protected customer-owned mutations | privileged Shopify Admin data, separate per-screen fetch clients, assuming scopes imply metafield access |
| Customer Account JILL presentation primitives | `extensions/jill-account-dashboard/src/ui/AccountPrimitives.jsx` (create when used) | Shopify 2026-07 web components and semantic account state | storefront CSS injection, separate visual systems for each account screen |
| My JILL Rewards and personal Coupons presentation | `extensions/jill-account-dashboard/src/pages/Rewards.jsx` + `src/pages/Coupons.jsx` (create by extracting current owners) | `shared/rewards.mjs`, canonical wallet and sanitized promotion mirror | another points algorithm, coupon creation/repair, separate wallet truth |
| Native Profile shortcut to My JILL | `extensions/jill-account-home/src/AccountHome.jsx` | Shopify Profile extension target, hub route | recreating the full hub or durable customer settings engine |
| Customer Custom Orders/celebrations/saved UI | `extensions/jill-account-dashboard/src/pages/{CustomOrders,Celebrations,SavedPreferences,Settings}.jsx` (create after contracts) | authenticated customer data with verified ownership and consent | direct access to another customer's requests, duplicating storefront Custom Order form |
| Legacy standalone Coupons full-page surface | `extensions/jill-account-coupons/` until parity/menu migration, then retired | existing released page and links | permanent second Coupons owner or silently deleting an installed Shopify account route |
| Customer durable profile/preferences | one explicit Shopify-metafield or backend persistence owner when introduced | authenticated customer identity | arbitrary browser-supplied customer identity |
| Migration procedure/status | `docs/MIGRATION_BLUEPRINT.md` | feature contracts/QA evidence | implementation behavior |
| Certification requirements | `docs/QA_CERTIFICATION.md` | architecture/feature contracts | production business rules |
| Durable JILL product history/context | `docs/PROJECT_CONTEXT.md` | historical evidence | normative implementation ownership |
| Architecture decision history | `docs/DECISIONS.md` | dated decisions | rewriting current contracts |

## Registry rule

WORK quote Save recovery belongs to `services/jill-order-desk/work-quote-save-flight.mjs`
(identity-scoped browser operation metadata and cross-tab lock),
`work-quote-readback-policy.mjs` (restore decision), and the existing
`work-quote-draft-read.mjs` / `work-quote-save-boundary.mjs` (authenticated
D1 operation receipts/CAS). The browser marker contains only operation ID,
expected draft revision and source revision. It is never quote storage,
identity authority or proof of a completed write. No new durable ledger.

WORK connected release additions (2026-10-18):

| Domain | Canonical owner | Boundary |
| --- | --- | --- |
| Zero-byte HTTP body validation | `backend/empty-http-body.mjs` | Bounded stream validation shared by account reads and gateway diagnostics; no authentication decisions. |
| Customer reply ingress | `backend/custom-order-conversation.mjs` | Fresh WORK customer session, bounded command, domain-separated HMAC; the existing Google event writer remains the only event commit authority. |
| Public request thread | Existing Google `CustomOrderEvents` writer and `jillCustomOrderPublicThread_`, with the account projection in `backend/custom-order-account-read.mjs` | Public messages/status only, no internal notes or staff identity. |
| My JILL Contact account transports | `shared/customer-contact-tickets.mjs`, `shared/customer-contact-thread.mjs`, `shared/customer-contact-claim.mjs`, and existing `shared/customer-contact-conversation-v2.mjs` | Versioned bounded public projections, existing receipt-checked V2 reply transport, fixed WORK endpoints, fresh Shopify session token per request, abort and default-OFF behavior | Account/claim authentication, email-based ownership, UI feature activation, private fields, new endpoints or persistence |
| Verified account scope lifecycle | Existing `shared/customer-account-api.mjs` scoped reader + `shared/myjill-account-scope.mjs`; `extensions/jill-account-dashboard/src/hub/useAccountScope.mjs` observes that lifecycle for isolated Contact and opt-in Custom Orders native projections | Canonical Shopify query, generation-fenced verification, abortable token/request lease and fail-closed ephemeral owner fence | New authentication/session credentials, JWT parsing, server authorization or changing existing Rewards behavior |
| Isolated My JILL Contact composition | `extensions/jill-account-dashboard/src/contact/ContactComposition.jsx` with existing ContactRequests/ContactThread/ContactConversationV2 page owners | Default-OFF composition, in-memory draft container and explicit read/thread/reply gates; remount screen across OFF transitions | Ninth route registration, identity inference, new network adapter, durable state or activation |
| My JILL Contact ephemeral reply ledger | `shared/customer-contact-draft-ledger.mjs` | Freshly verified owned-ticket keys, immutable pending operation and exact ACK plus public thread readback before clearing; stale callback pruning | Authentication, durable storage, network sends, automatic retries, email ownership or success from matching text alone |
| WORK Contact account authorization | Existing `backend/work-contact-account-read.mjs`, `backend/work-contact-thread-read.mjs`, and `backend/work-contact-conversation-v2.mjs` | Signed Shopify account verification and exact claimed D1 owner before public projection; independent gateway/HQ gates | Browser-selected owner identity, guest autoclaim, bypassing flags or duplicate Contact ledger |
| Fresh runtime inventory | `scripts/collect-work-runtime-readonly.mjs` | Current allocations and metadata, no deployment/receipt reuse or credential mutation. |
| Minimal WORK diagnostic release | Existing `work-gateway-diagnostic-release-policy.mjs`, with `prepare-work-gateway-diagnostic.mjs` source selection and `release-work-gateway-diagnostic-owner.mjs` execution | Verified current baseline; exact old source plus reviewed diagnostic changes; separate new one-use attempts, no old receipt reuse or secret changes. |
| WORK catalog read projection | `services/jill-order-desk/work-catalog-read.mjs` | Owner plus per-feed online product/inventory/location scopes; bounded Shopify reads and independent shop/currency verification, native Admin edits, no D1 catalog copy. Untracked inventory is unknown stock, never zero capacity. |
| Customer quote preview projection | `shared/work-owned-quote-preview.mjs` | Already owner-verified quote response, bounded public lines and five reconciled USD totals; read-only compact projection | Private costing/metadata passthrough, new pricing math, identity authority, approval or financial commands |
| Signed quote-decision request-history projection | `services/jill-order-desk/work-quote-decision-history.mjs` + `backend/google-apps-script/JILL_WORK_QUOTE_DECISION_HISTORY_SOURCE.gs` | Existing immutable agreement receipts projected once into existing CustomOrderEvents; exact signed operation ACK/readback, existing ledger ordering and customer-response public fields | New decision storage, booking/calendar events, customer messaging/mail, financial execution, route activation |
| Private quote publication/account composition | `services/jill-order-desk/work-quote-source-boundary.mjs` | Existing online Owner/D1 and verified Customer Account boundaries composed with fresh signed canonical owner/revision/intake-hash proofs and immutable agreement authority; default OFF | New ownership/authentication/storage, browser source claims, public private-proof fields, invoice/payment/booking execution |
| Immutable quote agreements and recoverable commerce intent | `services/jill-order-desk/work-quote-agreement.mjs` and `quote-proposals/0009_work_quote_agreements.sql` | Exact private delivery terms and calculation/owner/source fingerprint, mandatory server-authorized source recheck before publication, operation-unique immutable snapshot and revision CAS, canonical-owned customer/decision projection, one revision-bound decision receipt, atomic acceptance/outbox, verified accepted snapshot for immutable Shopify draft intent, one-create claim and one resource link; no manual paid state. Remote migration/activation remains gated. |
| Authenticated Shopify Draft Order readback | `services/jill-order-desk/work-draft-order-read.mjs` | Existing Admin SDK + WORK Owner policy, server-owned accepted intent/observed GID, bounded exact read/operation-tag lookup, native facts and immutable correlation verification | Browser order IDs/claims, new credentials/client/store, customer-facing raw payloads, create permission from failed/empty reads, mutations |
| Controlled Draft Order dispatch | `services/jill-order-desk/work-draft-order-dispatch.mjs` + existing immutable agreement claim owner | Canonical disabled `draft.create` policy before claims and private SDK handoff, exact current operation/intent binding and spent-claim recovery; no policy override | Alternative authorization, claim reset/replacement, ACK-as-confirmation, enabled provider mutations or financial release |
| Shopify Draft Order create-command composition | `services/jill-order-desk/work-draft-order-create-command.mjs` | Existing verified native intent + canonical stamp, immutable source-only mutation variables, non-confirming ACK → observed ID handoff; dispatch OFF | New pricing/ownership/state storage, SDK dispatch, customer notes/private metadata passthrough, invoice/payment/booking authority |
| Accepted agreement → Shopify draft intent | `services/jill-order-desk/work-quote-commerce-handoff.mjs` | Existing accepted immutable snapshot, exact native calculation input/fingerprint and fresh matching Shopify calculation; deterministic input under the existing acceptance operation ID | New order/price authority, private metadata passthrough, provider execution or a second commerce lifecycle |
| WORK Shopify quote calculation | `services/jill-order-desk/work-quote-calculation.mjs` | Official online SDK Owner + existing D1 policy, same WORK app/shop, server-loaded quote intent, exact Shopify decimals/customer/lines/personalization/discount read-back; missing address holds publication | Public ingress, browser pricing authority, a wallet, draft creation, invoice, payment, implied final tax without an address |
| Universal Rewards arithmetic and migration planning | `backend/rewards-policy.mjs` | Backend-only versioned policy consumed by the canonical Rewards owner on activation; no independent HQ wallet or active v13 policy change. |

A new domain requires an explicit row here before it receives a new canonical owner. Two rows may not claim the same responsibility.

Placeholder language such as `when introduced` or `when extracted` means the responsibility is reserved but no implementation file should be created until the feature actually exists. Empty scaffolding does not count as architecture.

The current combined Apps Script file remains production code during migration. New backend work must follow the ownership rows above rather than adding more unrelated responsibility to the monolith.


## Custom Order final-pass ownership clarification — 2026-09-12

- `jill-custom-order.js` may orchestrate cross-product Custom Order personalization, but physical eligible-unit identity/count must come from `JILLPersonalization` and canonical product capability profiles. It must not own separate units-per-quantity arithmetic.
- Product-level required personalization/reference semantics come from the full canonical Shopify capability profile; the generic Custom Order choices may only become stricter from that truth, never weaker.
- `jill-forms.css` owns Custom Order large-card botanical presentation and consumes the same `--jill-botanical-field` foundation asset. It does not own a second botanical asset or decorate ordinary controls.

HQ visual edition release profiles reuse `scripts/release-work-hq-visual-theme-owner.mjs`; v2 static profile is `scripts/release-work-hq-studio-owner.mjs`, with exact reviewed presentation inventory/logic guard in `scripts/check-work-hq-studio-only.mjs`. They own release commands only, never merchant, quote or wallet truth. See `docs/WORK_HQ_STUDIO_VISUAL_RELEASE_2026-10-19.md`.

## HQ navigation and dashboard ownership

| Domain | Canonical owner | Allowed inputs and responsibility | Prohibited responsibility |
| --- | --- | --- | --- |
| WORK SDK authentication fan-out | `services/jill-order-desk/work-admin-auth-once.mjs` | One SDK attempt per incoming request; independent rejected Response bodies per parallel loader | Cross-request sessions, fake auth, repeated exchanges, swallowed redirects |
| WORK raw-document Admin destination | Existing `services/jill-order-desk/shopify-host/sdk-config.mjs` + Worker HTTP entry | Canonical WORK shop/client, path-only destination for top-level documents | Query/token forwarding, public data access, alternate app or shop |
| HQ dashboard counts | Existing Home loader and canonical inbox reader/`inboxStats` | Authorized Owner projection, streamed aggregate-only Home stats | Separate counter store, customer records in Home, zero from failed reads |

Navigation repair release profile `scripts/release-work-hq-navigation-owner.mjs` delegates to the existing release driver with a separate reviewed inventory and unused receipt namespace; scope is explicitly not visual-only. See `docs/WORK_HQ_NAVIGATION_RECOVERY_2026-10-19.md`.

The compact edition uses `scripts/work-hq-density-package.mjs` to compose the
existing runtime source plus exactly seven reviewed presentation files, and
`scripts/release-work-hq-density-owner.mjs` for a distinct one-use profile through
the shared visual release executor. This packaging owner excludes unreleased
quote business code; it owns no merchant authority or data. See
`WORK_HQ_COMPACT_VISUAL_RELEASE_2026-10-19.md`.

Exact original request presentation remains in
`app-home/app/components/WorkOriginalRequestDetails.tsx`: `WorkOrderDetails`
and `WorkOrderDetailsContent` own the shared customer/event/instructions
presentation; `WorkOriginalRequestDetails`
owns item/variation/personalization rendering. Both consume the same verified
exact-submission model and shared unavailable/ID guard. The inbox card controller invokes the existing authenticated exact-ID loader
only on opening. Presentation owns no persisted request state or identity rule.


Order details release packaging reuses `prepareReviewedPresentationBuild` in
`scripts/work-hq-density-package.mjs`; the historical density defaults remain
frozen. `scripts/work-hq-order-details-package.mjs` supplies the ten-file reviewed
inventory and isolated build hook, and `release-work-hq-order-details-owner.mjs`
supplies the exact current baseline/one-use namespace to the canonical visual
release executor. This owns release boundaries only, not request truth.
The existing runtime collector owns selecting the corresponding HQ/gateway
health header; strict release health certification stays in its existing owner.

The inbox polish v1 release extends that same **frozen Order details presentation
overlay** with `WorkRequestQuickActions.tsx`, using
`scripts/work-hq-inbox-polish-package.mjs` for exact 11-file Git blob checks
and isolated baseline composition and `scripts/release-work-hq-inbox-polish-owner.mjs`
for its OWN new one-use receipts. Neither script owns business commands,
authorized reads, quote state, payments, customer profiles or LIVE.
See `docs/WORK_HQ_INBOX_POLISH_RELEASE_2026-10-20.md`.

Shopify paid-order and fulfillment query owner: `services/jill-order-desk/work-order-read.mjs`; native Shopify facts only, bound through the existing accepted agreement and linked Draft Order. The existing `reconcileWorkOrder` consumer in `work-quote-agreement.mjs` owns compare-and-set resource linkage and sticky quarantine; `work-quote-source-boundary.mjs` composes verified readbacks. No independent financial/fulfillment authority or status persistence.

Invoice eligibility, spent-send receipts and ACK/readback reconciliation: existing `work-quote-agreement.mjs` and its inert 0009 proposal. Native invoice proof stays in `work-draft-order-read.mjs`; private permission composition in `work-quote-source-boundary.mjs`. No new SDK/client/database or payment state authority.

Exact-owner native Order public projection: existing `work-quote-source-boundary.mjs` signed query, `backend/custom-order-account-read.mjs` list enrichment and `shared/work-owned-quote-preview.mjs` allowlist/native status vocabulary. The existing Custom Orders reader/screen reuse `useAccountScope` leases; no new authentication, Shopify client, route or order store. Default OFF until server-owned merchant read authority is commissioned.

M6 E0 request-kind/capability boundary: existing `services/jill-order-desk/work-unified-inquiry-bridge.mjs`, specified by `docs/EVENT_SERVICE_DOMAIN_CONTRACT.md`. It maps only verifier-minted legacy Custom Order references to `custom_product`; `event_service` is recognized but unavailable until its authoritative intake adapter/guest policy is chosen. Existing immutable agreement and Shopify owners are reused. The JILL booking domain is the logical booking/availability owner, but storage/confirmation policy remain unselected. No calendar owner, resource allocator, second quote engine or booking writer is introduced.

M6 event-intake authority (Owner decision): existing signed Google WORK request pipeline. `backend/work-event-intake.mjs` owns event normalization and signed source adaptation; source-only `JILL_WORK_EVENT_INTAKE_SOURCE.gs` reuses canonical Submissions/CustomOrderOwners/CustomOrderEvents and the same script lock. `work-request-claim.mjs` owns shared proof digest/constant-time comparison, preserving Contact bytes. Existing Customer Account verification is the only signed account boundary. Event guest claims are explicit exact-inquiry operations, never product retroclaims or email association. No router, provider flag or booking authority is activated.

M6 booking availability/conflict owner: `services/jill-order-desk/work-event-booking.mjs`. One resource-check implementation consumes a complete authoritative transactional snapshot and existing minted event/immutable agreement references. The private reservation kernel requires serializable atomic storage; the selected WORK D1 adapter remains unwired. Existing merchant policy owns disabled booking read/confirm actions. No new quote/payment/customer authority. Fixture-only SQLite storage proves the transaction contract without a source migration or provider binding.

Historical availability checkpoint: booking storage authority was then unselected. Required transaction/read-set/expiry contract and unresolved resource owners are recorded in `docs/BOOKING_STORAGE_TRANSACTION_CONTRACT.md`. WORK D1 was then only a candidate: the generic callback cannot be passed directly to D1.batch. The subsequent Owner selection and implemented adapter are recorded below. No provider dependency or factual resource/travel feed may be inferred from the local SQLite fixture, merchant grants or Shopify inventory.

Owner selected the existing WORK D1 boundary for booking storage. `work-event-booking-d1.mjs` owns the OFF-by-default adapter; its schema-definition module owns an inert proposal outside migrations. Atomic dependency/expiry validation must preserve the existing single availability evaluator. Resource/travel authorities remain unresolved, with no implicit feed or verified-data fallback.


Operational booking source/maintainer choices remain pending, separate from selected WORK D1 storage. `docs/BOOKING_RESOURCE_SOURCE_DECISIONS.md` owns the current decision packet and evidence; it proposes HQ-maintained crew/equipment/venue/travel/resource plans without appointing maintainers or enabling writers. Existing merchant roles, merchandise inventory and customer venue notes remain their original facts, not booking availability authority. Missing or unverified operational facts block confirmation.


Owner approved HQ-managed crew, equipment, verified venue and directional buffered travel facts. `services/jill-order-desk/work-event-resources.mjs` owns authenticated edit/review commands and current-receipt verification into the existing D1 reservation adapter. Existing booking facts remain the only current resource register; immutable review receipts share its protected epoch/atomic batch. No route or deployed writer is enabled. Source-only merchant capability requires Owner or explicit existing staff grant; booking.confirm remains disabled.


Agreement-bound resource plan review/readback extends `work-event-resources.mjs` and the existing immutable HQ review receipt owner. The reviewed plan binds exact accepted request/source/agreement/schedule/venue and resource review revisions; it owns no booking state. The existing D1 epoch serializes receipt revisions and reservation checks. No new table, route, authentication, booking lifecycle or capacity algorithm is introduced.


M6 approved booking payment policy is owned by `services/jill-order-desk/work-event-payment.mjs`, consuming the immutable agreement authority, existing signed WORK history transport, native Shopify readback and existing D1 reservation kernel. It derives revision-bound signed terms (no rewrite of historical quotes), checks authoritative document-signature/one-time-consent receipts, and models autopay without dispatch. Shopify remains the only financial truth; no balance/payment database is introduced. Missing authoritative signature/consent proof fails closed. Booking/provider/autopay dispatch remain OFF.


Explicit event document signing and separate one-charge consent/revocation extend `work-quote-agreement.mjs`, its existing Customer Account source boundary and signed authority-evidence reader. Immutable command receipts live in the agreement authority's inert schema proposal, not the resource register or a second customer/payment database. Existing D1 dependency generation protects their writes and booking checks. Request ownership is the supported signer authority; no unsupported delegation or client-supplied provider-method ownership is inferred. Default-OFF/unrouted composition only.


Event guest claims now use the Owner-approved seven-day policy in the existing signed Google intake owner. Server-recorded issuance and original expiry are immutable on submission/claim retries; no new claim can bind ownership at or after cutoff. Completed exact-operation receipt recovery is not a new claim or deadline renewal. Node serializes the same approved policy; Contact/shared legacy claim authority remains unchanged.


M7 Catalog access remains owned by the existing merchant policy and work-catalog-read.mjs. Owner plus per-feed online scopes is the current approved contract; no staff capability is implicitly enabled. The read owner rechecks current authority/session/scopes and exact staff identity after upstream resolution before releasing data. Cursor/title search stay Shopify-native, with existing evidence reused.
