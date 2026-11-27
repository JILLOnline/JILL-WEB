# HQ request and message management contract

## Status and Owner direction

This is a source design and acceptance contract, prepared against the
2026-11-27 UTC continuity checkpoint. It defines work still to implement;
it does not claim that these controls are installed or operational.

The Owner requires every request and message to be selectable individually
or in bulk and to support editing, deletion, archiving and moving through a
consistent experience. This is a prerequisite to the upcoming HQ, My JILL
and Shopify Rewards integration. The latest engineering handoff names the
[Events lifecycle audit contract](EVENT_BOOKING_LIFECYCLE_AUDIT_CONTRACT.md)
as the next source task. That contract defines the booking effects that
inbox management must keep separate.

The Owner's product standard is: **the app should feel like Shopify thought
of it, but better**. The [shared visual system](JILL_HQ_VISUAL_SYSTEM.md)
records that direction. Here it means familiar selection, resource lists,
contextual actions, clear save feedback and useful recovery, with JILL's
connected request, conversation, quote and event context.

The capability requirement and before-Rewards priority are confirmed Owner
instructions. Recoverable Trash, folder semantics and revision-based message
corrections below are proposed implementation semantics. They are concrete
review material, not newly approved retention, customer-visibility or
permanent-erasure policy.

## Reviewed source and gaps

| Source | Exact checkpoint |
| --- | --- |
| Canonical state | [85158b02](https://github.com/JILLOnline/JILL-WEB/blob/85158b02e937f90ddb59f1dfc7b707951c1c593a/docs/PROJECT_STATE.md) |
| HQ base | [a29bd559](https://github.com/JILLOnline/JILL-WEB/commit/a29bd559dfc5b1df177da64e297cc6f3a338f230) |
| Requests editor review | [20b67826](https://github.com/JILLOnline/JILL-WEB/commit/20b678269e6a77e000d5876f12cd6bf95bd362ed) |
| Combined lifecycle and Catalog candidate | [6588f1a8](https://github.com/JILLOnline/JILL-WEB/commit/6588f1a8ad7f3592778e697f5ffcb7e1a8cce466) |

These are separate lanes. This document does not merge the newer HQ editor
into the combined candidate or establish an installed source version.

| Area | Existing reviewed source | Missing |
| --- | --- | --- |
| Requests | Individual status/stage updates and replies; Active, Archive and All views; gated remove/restore metadata | Multi-select, bulk commands, general amendments, distinct Trash and destination folders |
| Messages conversations | Open one authorized Custom Order thread and append a reply | Multi-select, thread organization, bulk actions and existing-message management |
| Individual messages | Read canonical merchant/customer posts with source context | Selection, content revisions, hiding/withdrawal and management projections |
| Contact Us | Authorized ticket list; gated status changes and new replies | Selection, bulk actions, organization, amendments and existing-message management |

The [request archive model](../services/jill-order-desk/work-request-archive-model.mjs)
combines completed/cancelled status with a manually removed flag. Its
[store](../services/jill-order-desk/work-request-archive-store.mjs) never deletes
canonical intake. Restoring a manually removed completed/cancelled request
clears the flag but leaves it in the status-derived Archive view. This is not
a distinct Trash or general folder model. The reviewed Messages screen does
not consume that Requests archive overlay.

The request list and archive projections are bounded at 50 records. Contact
returns a bounded page and `has_more`. A true all-matching selection requires
authoritative continuation/selection support, not a different checkbox label.

## Selection units and consistency

| Unit | Stable typed identity | Management surface |
| --- | --- | --- |
| Product or event request | Verified shop, canonical kind and request ID | Requests and its existing detail |
| Contact request | Verified shop and Contact ticket ID | Contact Us and its existing detail |
| Conversation | Typed source and canonical parent request/ticket ID | Messages or the existing Contact conversation |
| Individual message | Typed parent plus immutable message/event ID and content revision | Selection mode within an authorized conversation |

The toolbar names the unit and exact count. The same item retains the same
metadata, eligibility and revision wherever rendered. Shared controls dispatch
to existing domain writers; they do not create another content ledger.
Status events, quote decisions, signatures and payment receipts are not
editable message bodies because a timeline renders them beside messages.

Proposed organization scope is merchant-private. Request placement and
conversation placement are explicit typed targets. Archiving a request does
not silently archive its conversation or hide it from its customer. A combined
action must preview both targets and report both receipts. Individual posts
may be filed or hidden from a merchant view while retaining their parent and
chronological source identity; Move never reparents a post into another
customer's conversation.

## One selection and action pattern

1. Each row has an accessible checkbox independent of its open/detail action.
   The header checkbox selects the current page and exposes mixed state.
   Individual-message selection is distinct from whole-conversation selection.
   Provide Clear selection.
2. Show a contextual toolbar with the exact count and the same actions as the
   single-item menu: Edit, Move, Archive, Delete and restore actions. Explain
   ineligibility where useful. A working control requires a real authorized
   command.
3. Distinguish **Select this page** from **Select all matching records**.
   All matching requires a server-verified query, complete count, frozen typed
   IDs/revisions and bounded execution. Newly arriving records never join a
   submitted batch. The current 50-record snapshot is not the entire store.
4. Explicit IDs may persist across pages in the same query; show the total and
   selected items outside the current page. Changing search, filters, folder,
   source kind or account clears selection with an announcement. Sorting may
   preserve IDs and never targets row positions. Revalidate a frozen selection
   before executing it.
5. Bulk preview names the action, count, destination/fields, customer visibility
   and excluded items. Ordinary reversible single-item organization stays short,
   with receipt-backed Undo when valid.
6. Preserve filters, location and scroll when returning from detail. After a
   row disappears, move focus to the next sensible item or list heading.

Preserve the reviewed full-width Requests editor, `aria-controls`, focus
entry, Escape dismissal and return to its opening button. Checkbox interaction
must not expand rows, send commands or discard drafts. The
[editor browser proof](https://github.com/JILLOnline/JILL-WEB/blob/20b678269e6a77e000d5876f12cd6bf95bd362ed/scripts/test-work-hq-requests-editor-browser.mjs)
is a regression baseline, not proof of the new selection controls.

## Action semantics

| Action | Single item | Bulk behavior | Durable meaning |
| --- | --- | --- | --- |
| Edit operational fields | Edit eligible status, stage, note or organization fields in context | Explicit common-field change or per-item values; untouched fields stay unchanged | Existing domain command and revision check |
| Amend request details | Correct working details linked to the original intake | Preview each affected request and field; reject unsupported mixed edits | Authorized amendment with actor/reason; original submission remains inspectable |
| Edit an authored message | Save a new content revision and show edited state | Explicit replacement or per-message values with before/after preview | Canonical revision/audit; no new send implied |
| Archive | Remove from the active merchant work view | Same reversible command per target | Organization state independent of production/payment/booking status |
| Delete | Proposed everyday behavior: move to recoverable Trash | Preview targets and visibility; retain individual results | Distinct tombstone/receipt, not an alias for Archive |
| Restore | Restore from Trash or clear manual archive metadata | Same command using each observed metadata revision | Visibility only; no terminal-status reopening or booking reconfirmation |
| Move | Choose a verified merchant destination | Same destination for eligible selected targets | Organization metadata retaining source/type/customer/conversation identity |

For bulk edits, distinguish **Leave unchanged**, **Set value** and **Clear
value**. Clearing is explicit. Preserve per-record transition evidence,
including the existing completion handoff requirement. A folder/status label
cannot change payment, fulfillment, quote acceptance or booking truth.

Original intake is signed history anchoring ownership and quote source hashes.
An edit creates an authorized working amendment and current projection; it
does not rewrite that original. Changes to a booked event's schedule, venue
or accepted terms use the agreement/booking amendment path in the Events
contract.

### Message correction and deletion

An HQ reply can gain an edited revision while original author, source time,
operation and prior content remain attributable in authorized audit. Staff
cannot replace customer-authored text and make it appear written by the
customer. Staff corrections, annotations and redactions name their actual
author.

Separate merchant-private hiding/organization from customer-visible
correction or withdrawal. My JILL projects the same committed content
revision and edited/withdrawn marker after verifying ownership. System facts
retain their domain receipt even when ordinary content is hidden. A withdrawn
post may show a content-free marker preserving understandable chronology.

Customer-visible removal/restoration, redaction and retention require a
recorded policy before those writers are enabled. A portal edit does not
claim to recall delivered email. Queued/delivered copies retain actual
provider/operation state; editing cannot silently schedule another notification
or reuse a spent send.

The current signed Google merchant path calls `jillWorkHqQueueEmail_` for
`kind=message` in
[`JILL_Custom_Order_Automation_REWARDS.gs`](../backend/google-apps-script/JILL_Custom_Order_Automation_REWARDS.gs).
That is an append-and-queue path, not an existing-message editor. A correction
or withdrawal must use an explicit operation in the same canonical history
owner and must not reuse that append command to create another post/outbox
entry. Any requested follow-up message is a separate deliberate action.

### Folders, Archive and Trash

Load real authorized destinations from the organization owner. Arbitrary
folder IDs, source ledgers, customer accounts and Shopify statuses are not
move destinations. Archive and Trash have explicit semantics. Saved searches
are query definitions, not writable folders without an explicit mapping.

Custom folder creation/rename and hierarchy require a scoped organization
schema if included. Do not promise a destination before it can be persisted
and read back. Preserve automatic completed/cancelled classification during
an additive transition; explain why clearing a manual archive marker may
leave a closed request outside the active work view.

Permanent purge is a separate future operation requiring retention, reference
and cross-system erasure rules. No purge timer or destructive cascade is
selected here.

## Canonical owners and commands

| Concern | Existing extension point |
| --- | --- |
| Identity/permissions | [Merchant policy](../backend/jill-merchant-policy.mjs) and [merchant access](../services/jill-order-desk/merchant-access.mjs) |
| Request status/notes/public history | [Merchant command](../services/jill-order-desk/merchant-command.mjs), its [contract](../services/jill-order-desk/merchant-command-contract.mjs) and the signed Google writer |
| Organization metadata | Extend the [archive store](../services/jill-order-desk/work-request-archive-store.mjs) and [model](../services/jill-order-desk/work-request-archive-model.mjs); content stays in its existing source |
| Request conversation | [Request thread](../services/jill-order-desk/work-request-thread.mjs), [canonical conversation](../backend/custom-order-conversation.mjs) and existing customer readers |
| Contact status/messages | [Contact status](../services/jill-order-desk/work-contact-status-change.mjs), [message writer](../services/jill-order-desk/work-contact-message-write.mjs) and existing Contact readers/reply owners |
| Bookings/allocations | Existing booking authority under the [lifecycle audit contract](EVENT_BOOKING_LIFECYCLE_AUDIT_CONTRACT.md) |

Existing writes are Owner-restricted. Add capabilities to the same server
policy; staff expansion remains a separate decision. Showing a button or
possessing an ID is not authority. Recheck shop, actor, ownership, capability
and freshness after async work and at the durable boundary. Preserve existing
same-origin, bounded-input and signed-source checks.

Every command binds contract/action, typed entity, shop, actor, stable
operation ID, normalized input hash, applicable expected source revision and
an independent expected management/content revision. The current archive
store checks source revision but lacks compare-and-set of its own metadata
revision. Close that gap before supporting competing archive/restore/move
commands. Do not conflate source and organization revisions. Update current
projection and append audit/receipt atomically within the existing authority.

Return the original operation receipt separately from current state. An old
operation remains recoverable after a later change without masquerading as
the latest state. Same operation/action/actor/input recovers the original
result; changed input conflicts. An uncertain response keeps the same
operation ID and uses readback. Timeout is not proof of rollback.

## Bulk execution and recovery

A bulk coordinator orchestrates individual owners; it creates no second
content authority or permission bypass. Persist batch identity, frozen
selection/action and stable per-item operation identities before dispatch.
Revalidate each revision and capability. Bound size/concurrency to the source
contracts; an unbounded browser request loop is not a bulk transaction.
Stopping a running batch stops undispatched work and preserves committed
receipts.

Google request writes and D1 Contact/organization writes are not one atomic
cross-provider transaction. Report each item as committed, already committed,
stale/conflicted, ineligible, denied, unavailable or unconfirmed. A batch with
unresolved results is explicitly partial. Denial details must not leak another
customer's contents.

Retry unresolved items with their original operations, first reading back
uncertain commits. Already committed items are not replayed as new commands.
Undo is a new authorized inverse command against current revision, linked to
the original receipt. Intervening changes can make Undo conflict; preserve
history and explain that result.

## Effects across JILL

| Management action | Required effect |
| --- | --- |
| Archive/Move/merchant-private Trash | HQ organization only; My JILL ownership, accepted terms and underlying request remain |
| Customer-visible amendment/correction | Same authoritative revision in HQ and owning customer's My JILL; other customers denied |
| Request status update | Existing state machine/public-private notes; no inferred booking, financial or fulfillment change; a Cancelled request with an active booking explicitly identifies that booking as still active |
| Event request deletion/archive | Confirmed booking and active Calendar/resources remain intact; preview/result explicitly states that the booking remains active and links to its details |
| Restore request | Restore visibility; never recreate a booking, order, payment, coupon or send |
| Message move/withdrawal | Preserve parent/customer and domain receipts; no cross-customer reassignment |
| Bulk operation | Same effects as individual commands; no hidden invoice, refund, Rewards, message or calendar-provider dispatch |

For each affected confirmed booking, expose the separate Cancel booking
action only when implemented and authorized. Otherwise explain the next
operational step in its detail view. Bulk review names the affected bookings
and preserves that context in partial results; hiding a request must not
make its ongoing booking obligations easy to overlook.

Protect Rewards v13 balances/coupon terms, Shopify financial truth, Product
Options and original Custom Order behavior. The coming Rewards workspace
should reuse this selection/action experience after the management prerequisite,
with its own ledger permissions and receipts.

## Implementation sequence and acceptance

1. Review this contract and the Events audit contract. Extend single-target
   revisions/receipts in the existing owners, including content visibility
   and destination contracts.
2. Add authoritative bounded selection/paging and durable bulk coordination.
   UI selection is presentation state; scope and results are server-owned.
3. Connect the same real commands to individual menus and bulk controls across
   Requests, Messages and Contact Us. Preserve reviewed HQ editor behavior
   and Owner-accepted My JILL Messaging.
4. Verify focused source/transaction behavior and mounted responsive actions,
   then the separately authorized signed WORK journey after exact runtime
   identity and the Owner's app-link prerequisite are established.

| Acceptance case | Required result |
| --- | --- |
| One/some/page/all-matching selection | Exact named unit/count, mixed checkbox state, no hidden expansion |
| Filter/page/sort changes and arrivals | Documented scope; no row-position targeting or new batch members |
| Selection while editing | No accidental action/draft loss; full-width portal, focus and Escape preserved |
| Individual vs bulk | Same authorization, semantics, revision checks and receipts |
| Common-field editing | Untouched values preserved; explicit clears and mixed-value preview |
| Two-tab edits/archive/restore/move | One revision winner; stale operations cannot overwrite later metadata |
| Lost ACK/partial batch | Exact recovery; no duplicate correction, send or new operation for uncertain work |
| Trash/Archive/Move/Restore | Distinct effects; identity/history retained; closed-status behavior clear |
| Message correction/withdrawal | HQ/My JILL consistency, original attributable, no customer impersonation; original send/outbox identity and entry count unchanged |
| Linked quote/paid order/confirmed event | No hidden financial/booking mutation; use explicit domain action |
| Owner/denied staff/Customer A/B/guest | Server access enforcement and no cross-customer leakage |
| 390/768/1440 px, keyboard, screen reader | Reachable controls, readable density, visible focus and announced outcomes |
| Source failure/gated command | Honest unavailable/recovery state; no empty-success or fake completion |

Extend existing archive, merchant-command, message-inbox, Contact and native
SQLite/D1 fixture owners. The editor browser test belongs to the 20b67826 HQ
lane and should be adopted narrowly there. Documentation review does not
rerun or claim acceptance of unchanged applications.

## Remaining policy detail

The broad feature requirement is clear. Before affected mutations are
implemented, record editable request fields, message correction/withdrawal
visibility, folder scope, restoration/redaction rules and retention. The
proposed everyday Delete is recoverable merchant Trash with original history
preserved. Permanent erasure, customer-initiated message editing and staff
grants are not inferred.

This review activates no route, flag, migration, deployment, provider
operation or customer message. Separate WORK release and authenticated
acceptance gates remain in the canonical project state.
