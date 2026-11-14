# M4 public quote preview totals — SOURCE

Parent: 8c4ed110e3e4d646a565ce237ba47d5b2fab348e (Contact isolated package SOURCE READY). Branch: jill/m4-quote-preview-boundary-20261114.

After completing Contact's source lifecycle, engineering advanced to M4 issue #197. Proven gap: shared/work-owned-quote-preview.mjs validated five public USD totals but spread every upstream totals field into its output. Added synthetic private costing, internal-note and audit fields to the existing quote preview regression; baseline failed the public-key allowlist (before.json). No actual deployed disclosure is claimed.

Smallest correction: replace the totals spread with explicit items_cents, shipping_cents, tax_cents, discount_cents and total_cents. Existing arithmetic, allowed states, revision/hash validation, lines, expiry metadata and frozen result remain unchanged. No pricing, backend, Rewards, UI or commerce execution change. Existing accept/invoice/create flags stay false.

After change, the focused preview/privacy test and existing quote-commerce handoff test each passed once (after.json). New assertions reject private-field passthrough and preserve immutable totals; previous tests retain exact amounts and hold states. No broad suites, screenshots or provider calls. Ownership and consolidated integration plan updated; whitespace check passed.

Contact remains SOURCE READY only for the isolated default-OFF package; ninth route and authenticated WORK acceptance remain unperformed. M0/runtime and 0003 migration boundary HOLD. Next M4 source work: Quote Studio publication/readback handoff under the existing immutable agreement owner, keeping exact revision/ownership and all execution gates. No merge, push, deployment, publication, migration, activation, customer/financial/Rewards operation or LIVE/KEEP change.
