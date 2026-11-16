# M6 event payment policy — approved source contract

Owner approved these business rules on 2026-11-15. Canonical policy implementation: services/jill-order-desk/work-event-payment.mjs. This is a source-only boundary built on f4cc9416; booking, provider, autopay, reminder and financial execution remain OFF.

## Amounts and venue-local dates

The deposit is 50% of the immutable agreement's final payable total, including its native verified taxes and agreed fees. Integer cents use half-cent-up rounding: 100001 cents splits into 50001 deposit plus 50000 balance. The balance is total minus deposit, never a separately rounded amount. No internal costs/margins or client-supplied totals enter this calculation.

The first scheduled setup is the beginning of the existing reviewed plan's occupied interval (event start minus its explicit setup duration). Take that date in the venue's retained IANA time zone, subtract seven calendar dates, and resolve 17:00 in that zone. Do not subtract 168 hours across DST. The reminder is 17:00 two calendar dates before that deadline. Version-1 plan has one interval; a future multi-session plan must provide its actual earliest setup through its reviewed schedule contract rather than guess additional appointments.

Before the deadline, net verified deposit payment may satisfy the payment prerequisite for explicit HQ confirmation. At the deadline or later, an unconfirmed booking requires full verified payment. Full verified payment is required before setup even for an already confirmed booking. Read-only setup eligibility exposes this requirement without authorizing setup, financial or booking execution.

## Immutable agreement and signature authority

The signed event document fingerprint covers the original immutable accepted agreement hash plus these exact payment terms: original request/customer/source, agreement revision/hash and acceptance operation, final total/deposit/balance, first setup, time zone, venue digest, balance deadline and reminder. A schedule/location/agreement change therefore changes the signed fingerprint. Historical version-2 quote snapshots and existing customer readbacks are not rewritten or retrospectively treated as signatures of new terms.

The existing agreement module now validates a document-signature receipt through a read-only extension of the same signed WORK authority transport. Its receipt must attest the verified customer/authorized signer, exact agreement revision/hash, combined document fingerprint, payment-terms fingerprint and signing time. The authoritative producer must verify the signer and delegation, if any; there is no new customer directory or authentication system. A customer Accept/history receipt is not silently substituted for this document signature. Missing/superseded/revoked/malformed/expired proof blocks confirmation.

The source reader verifies a fresh signed challenge response with the existing WORK authority secret; it has no default endpoint or secret, and the concrete producer is an explicit OFF composition. Signature/consent producers are now source-implemented in the same agreement authority; no provider route is commissioned. Local fixtures attest synthetic receipts only. Do not claim deployed signature capability or activate a provider to conceal this dependency.

## Shopify financial authority and final reservation

The existing authenticated native Order reader has an explicit opt-in amount query, pinned and schema-validated at API 2026-07. It preserves legacy Order/fulfillment and My JILL projections. Exact shop/customer/request/agreement/acceptance/Draft Order/Order associations must match. Net payment and outstanding values are native observations; authorization, invoice ACK, quote acceptance, Draft Order existence or an alleged PAID label cannot manufacture a deposit. Edited totals, canceled/refund-status conflicts, missing amounts or inconsistent currency/conservation fail closed for HQ reconciliation. It is not a second financial ledger.

Primary reference for net payment (received less refunded) and outstanding semantics: https://shopify.dev/docs/api/admin-graphql/2026-07/objects/Order . Only the existing authenticated SDK reader can mint the private payment proof; plain response-shaped objects are insufficient. Signature receipts are likewise verifier-minted. Evidence freshness uses the existing 60-second signed-history observation boundary, not a newly invented business grace period.

The canonical booking kernel still requires an explicit authorized HQ operation and its exact operation ID. It checks the payment/signature gate, rereads agreement, reviewed plan/resources and capacity inside the reservation transaction, then refreshes the payment gate before staging booking/receipt. Observation expiry and the pre-cutoff deposit deadline restrict the existing D1 final batch deadline. Changed D1 dependencies invalidate the epoch. Missing policy proof cannot bypass booking.confirm, which remains canonically OFF.

Payment is external authority: D1 cannot lock Shopify against later refunds. These are fresh authenticated point-in-time reads, not a distributed financial transaction or guarantee against subsequent provider changes. No provider write or synchronization lease is invented; commissioning must include authenticated acceptance and subsequent reconciliation.

When verified payment has arrived but plan/resource/capacity no longer permits reservation, the source result is needs_reconciliation / payment_received_resources_unavailable with HQ follow-up. It creates no reservation, auto-refund, booking or calendar row. Only genuinely confirmed bookings with committed receipts project to calendar; inquiry, signature, deposit/full payment or agreement acceptance alone does not.

## Optional one-time autopay model

Consent must be explicit for one charge of the exact balance/currency at the same venue-local deadline and exact agreement/document/payment-terms fingerprints. Its signed authority receipt records not_attempted, pending, succeeded or failed; it is not inferred from a stored payment method or customer email. If amount/date/revision changes, the previous consent cannot be reused. A partially prepaid balance differing from the consent amount also requires fresh consent; never overcharge to exhaust the old authorization.

An authenticated full-payment readback skips the charge before consulting consent, preventing an early payment from producing a duplicate charge. Pending/succeeded observations require reconciliation rather than another attempt. Failed charge returns HQ follow-up. Without usable consent, source returns a secure-payment-link fallback descriptor for later commissioning, not a fabricated URL or sent invoice.

The model returns no executable payment permission. There is no charge SDK call, scheduler, payment-token collection, reminder sender, link generator or active one-use charge claim. Exactly-once executable payment commissioning is separate and must reuse authoritative provider/operation safeguards; this package does not claim that an OFF model has charged or scheduled anything operationally.

## Gates and next dependencies

SOURCE policy/gate/model and opt-in payment observation are implemented against local SDK/signed-authority fixtures. Signature/consent receipt producers are source-complete; financial commissioning, authenticated WORK acceptance and actual customer-flow activation remain dependencies. Reschedule/cancellation/release audit and native event-service pricing mapping remain their separately scoped M6/E1 packages. Guest claim expiry is now approved at seven days from source-server issuance; see EVENT_SERVICE_DOMAIN_CONTRACT.md. M0/WORK/0003 HOLD; Contact OFF; Rewards v13 untouched and Levels deferred. No active migration or release gate changed.


## Explicit receipt producers — source closure

The existing Customer Account agreement source boundary now exposes a default-OFF read-only document projection and separate Sign, Autopay Opt In and Revoke commands. Accept still issues no signature. The verified Customer Account must exactly own the canonical request; supported signer authority is verified_request_owner. Unsupported delegated-signing claims fail closed rather than creating a delegation directory. The document projection uses the existing public quote plus allowlisted payment terms and exact server fingerprint; it omits source hashes, resource assignments, signer internals and provider references.

The immutable agreement authority stores explicit command receipts in its inert jill_work_agreement_evidence proposal. No new database or financial ledger. Each receipt binds operation/input/customer/request, exact agreement/document/payment terms, source-side signing time and signer authority. Consent is separate, positive opt-in for one exact amount/currency/charge instant; it optionally carries an opaque method reference only after a trusted server verifier confirms exact shop/customer/reference/freshness. Without a verified reference, customer may opt in with no stored method pending commissioning, or skip autopay and later use the pay-link flow.

Sign/consent/revoke share the existing D1 final epoch/schema/expiry guard. Immutable receipts and monotonic per-kind sequences serialize retries and competing updates. Same operation/input returns its original receipt/timestamp after lost ACK; changed actor/input/action conflicts. Revocation appends a separate receipt against the active consent; it never deletes audit history. Revocation is allowed for the owned consent even if the prior document/plan is no longer current. Source receipt ACK is not an active booking or payment confirmation.

The existing signed evidence reader now uses a concrete producer which reads stored receipts and recomputes current accepted agreement/reviewed-plan/payment terms. It never manufactures proof by echoing request fields. Changed agreement, setup/location/terms, amount or date returns superseded; revoked consent returns revoked. The HMAC request/nonce/response remains the existing authority protocol, with no endpoint or new secret commissioned. Every new producer receipt records signer authority; the reader preserves compatibility with the earlier signed source evidence shape while validating these new fields when present.

Actual executable autopay remains absent. Its eventual one-use provider claim must bind the specific consent receipt and recheck revocation/provider state before dispatch; a new opt-in cannot reset a spent charge claim. This source package creates no charge attempt, payment-method collection UI, link, reminder or calendar operation. Guest claim expiry is now source-implemented as the approved seven-day immutable issuance window. Only confirmed canonical bookings project to HQ Calendar; M0/WORK/0003 HOLD and all Rewards protections remain.
