# M4 next functional task

Authority: issue #197 (read November 14, 2026), preserving the existing Quote Studio, immutable source revision and private cost/public proposal separation.

Proven code-level gap: shared/work-owned-quote-preview.mjs validates five totals fields but returns `totals:Object.freeze({...q.totals})`, retaining arbitrary additional upstream fields. This disagrees with its compact public projection boundary. No deployed exposure is claimed.

Smallest correction: return only items_cents, shipping_cents, tax_cents, discount_cents and total_cents; test that added private costing/metadata fields cannot cross that projection. Preserve exact amounts, totals reconciliation, ownership prerequisites and all accept/invoice/create flags. This does not activate commerce or alter pricing/Rewards.
