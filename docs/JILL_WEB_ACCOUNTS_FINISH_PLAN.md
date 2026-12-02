# JILL-WEB Accounts finish plan

Scope is the JILL HQ Owner experience, My JILL customer account, and the backend contracts they share. This is the execution sequence for finishing Accounts within the existing [delivery dashboard](https://github.com/JILLOnline/JILL-WEB/issues/203). Giveaways are a deferred workstream. Keep native Shopify Orders and Profile as the authority for Shopify order and profile data. Each milestone closes on verified WORK evidence. Change this sequence or its acceptance criteria through an explicit owner decision recorded on the dashboard.

## 0. Establish the source and release baseline

- Recover and publish exact source for HQ v81 (`2fd4230c5aa36847ff746798de2190531351a839`) and My JILL housekeeping (`bd586fff9b13c8559f0e11b43e81a572937ca785`). Preserve the separate annual policy commit (`a4b429e0739a448ba231d68e15c06e4ce3ddcd58`). Keep historical v80 recovery tracked separately.
- Map runtime IDs to Git SHAs and record dependencies, schema, flags, test accounts, release and rollback paths. Baseline signed-in Rewards and Coupons on WORK, including a cross-account check. Independent investigation can proceed while source recovery is open.
- Exit evidence: accessible immutable source links, matching active WORK versions, signed-in baseline results and usable rollback targets.

## 1. Finish Rewards math and integration

- Trace purchase accrual, manual adjustments, spendable and reserved points, redemption, coupon issue/update/revoke, expiry, refunds, voids and reconciliation from HQ to My JILL and Shopify. Name one system of record for each field. Use fixed precision; define eligible spend, currency and rounding, refund attribution, caps, and duplicate or out-of-order events. Confirm current rules before changing rates. Reconcile deleted Shopify codes and release reservations exactly once.
- Separate annual eligible purchase points, lifetime eligible purchase points, wallet points, and reserved points. The candidate policy resets annual points on January 1 at midnight Eastern, keeps the wallet across years, and uses 100,000 lifetime points for a Silver floor and 250,000 for Gold. Effective level is the higher of annual qualification and the lifetime floor. Manual grants affect the wallet; redemptions do not reduce qualifying purchase points. Finalize annual cutoffs and returns policy against the local policy commit and recorded owner decisions before release. HQ v81 currently qualifies on lifetime purchase points.
- Verify boundary cases at one supported unit below, at, and above each threshold, including 100,000 and 250,000; verify year rollover and daylight offsets, large values, duplicate events, partial refunds, and migration of existing wallets and coupons. For example, a member at 250,000 lifetime with zero annual points starts at Gold under the candidate policy. Verify that revoking a coupon twice restores only one reservation.
- Exit evidence: documented calculation examples, reconciled ledger tests, signed-in HQ and My JILL results for the same authorized WORK account, correct Shopify discount state, and isolation from a second account.

## 2. Finish Requests and Messages together

- Revise only the outstanding HQ and My JILL interactions. Complete intake, exact detail, status visibility, and clear next actions. Cover supported Custom Order, Event, and Contact paths and preserve each path's identity and permissions.
- Prove one authorized public thread per eligible request. Verify both reply directions, revision conflicts, timeout/retry with the same operation ID, duplicate prevention, and reload readback. Keep internal notes private and report delivery only from delivery evidence. Define the unavailable and empty states for each side.
- Exit evidence: signed Owner and customer walkthrough from submit to detail, status change, reply in both directions and reload. Verify foreign account, guest and staff permission boundaries against the same fixtures. Track open scope in [HQ](https://github.com/JILLOnline/JILL-WEB/issues/163), [My JILL](https://github.com/JILLOnline/JILL-WEB/issues/164), and [Messaging](https://github.com/JILLOnline/JILL-WEB/issues/154).

## 3. Make notifications useful on both sides

- Map each supported event to its recipient and exact destination. Start with customer request updates and staff replies on My JILL, and new requests and customer replies in HQ. Derive unread counts from authorized event state and persist read acknowledgments per principal. Verify dedupe, reload, isolation, stale data and source-unavailable behavior.
- Replace the My JILL menu-like control with a clearly identifiable notifications entry that opens recent items and deep-links to the matching request or conversation. Verify the badge, read state, keyboard and mobile operation. Apply the same actionable model to HQ.
- Exit evidence: one event visibly reaches the correct surface, opens the right record, updates unread state after acknowledgment and reload, and is inaccessible to another account.

## 4. Close the functional scope

- Run the full signed-in Accounts journey for both surfaces. Verify identity and account switching, linked native Orders/Profile, request history and messages, notifications, Rewards and Coupons, and any in-scope quote or checkout handoff. For commerce, use the [quote-to-paid-order acceptance track](https://github.com/JILLOnline/JILL-WEB/issues/155) and its existing transaction authority. Confirm functionality of Saved, Celebrations and Settings where exposed. Capture empty, failure, retry, mobile, and keyboard behavior.
- Exit evidence: every in-scope feature has an exact WORK version, accepted signed-in results, and a known owner. Fix functional defects before opening milestone 5. Record explicit deferrals, including Giveaways.

## 5. Redesign My JILL and finish visuals

- Start from user tasks and remove duplicate destinations. Prototype a compact structure around Overview, Requests, and Rewards. Evaluate Messages within Requests while retaining a direct inbox entry if users need it. Group Coupons with Rewards and move secondary account functions into a logical account area. Retain deep links and Shopify-native navigation. Treat these groups as proposed until tested.
- Rework Explore around useful discovery or absorb useful destinations into Overview. Give important states and next actions visual priority. Review HQ density and consistency after My JILL navigation is stable.
- Exit evidence: signed-in walkthroughs and desktop, tablet and mobile reviews demonstrate findability, keyboard access, notification discoverability, clear states, and continued access to all supported features.

## 6. Finish and hand off

- Re-run the connected WORK regression after the visual release. Verify source-to-release mappings, rollback instructions, operational ownership, and unresolved deferrals on the dashboard.
- Exit evidence: a handoff another agent can use to find the exact code, reproduce acceptance checks, and identify the running WORK versions.
