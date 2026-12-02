# JILL-WEB universal contributor contract

This is the entry point for people and engineering agents working on JILL-WEB.

## Start every assignment here

1. Inspect the repository, origin, branch, HEAD, status, and worktrees with
   `git remote -v`, `git status --short --branch`, `git rev-parse HEAD`, and
   `git worktree list`. Identify dirty, untracked, and unpublished work before
   changing refs or files. Preserve it and use an isolated checkout when needed.
2. Fetch the relevant remote refs without switching the active checkout. Read
   the [current project state](docs/PROJECT_STATE.md) on the
   [canonical GitHub continuity branch](https://github.com/JILLOnline/JILL-WEB/blob/jill/work-engineering-continuity-review/docs/PROJECT_STATE.md).
   Use the branch version when a feature checkout lacks the file or has an older
   copy. During review, update the existing continuity branch.
3. Read the active milestone, its next executable task, and its evidence.
   Follow explicit assignment changes from the Owner. Historical plans, issue
   snapshots, and prior agent reports are context. Verify current source refs
   and runtime receipts independently.
4. Read the applicable ownership, feature and release rules before editing.
   Inspect the existing implementation and test entry points. Reuse proven work
   and run the tests relevant to the change and its integration risk.

## WORK release and owner acceptance

- Start from the exact source mapped to the running WORK release in
  [the environment registry](docs/PROJECT_STATE.md#environment-and-release-registry).
  Confirm the current provider allocation or active app version and rollback
  before staging. Reuse verified release artifacts and existing release paths.
- Complete each verified change on WORK in the same cycle when the applicable
  authorization and provider readback are in place. Feature-specific gates
  remain in force. Keep LIVE and KEEP protected.
- The Owner handles visual acceptance. Use automated checks without taking over
  the Owner's PC or browser. Preserve dated evidence and open milestones in
  [Dashboard #203](https://github.com/JILLOnline/JILL-WEB/issues/203).

## Checkpoint and handoff

1. Run applicable repository, domain, contract, failure, platform, and visual or
   accessibility checks. Record the commands actually run and their results.
   Review the scoped diff and keep unrelated files out of the commit.
2. Make a clean commit on a named development or review branch. Before an
   authorized non-force push, check the exact candidate's workflow triggers,
   branch filters and downstream deployment paths. Verify the advertised remote
   SHA after pushing. A source push carries no merge or runtime authorization.
3. Update [project state](docs/PROJECT_STATE.md) on its canonical branch in a
   durable commit. Record affected files, source branch and local/remote SHAs,
   evidence, failures, release status and gates, and the exact next action.
   Keep immutable details in existing test reports or receipts and link them.
4. If a push is blocked, record the branch and SHA as local-only, why it is
   blocked, and the approved recoverable location. Use a persistent workspace
   or an approved durable Git bundle/artifact. Verify recovery before leaving
   a disposable checkout. Never assume another agent has this machine, session,
   credentials or files. Exclude credentials and customer data from handoffs.

## Required read order

Before editing `theme/`, read:

1. `docs/JILL_THEME_CONSTITUTION.md`
2. `docs/DOMAIN_OWNERSHIP.md`
3. `docs/THEME_ARCHITECTURE.md`
4. `docs/FUNCTIONAL_ARCHITECTURE.md`
5. `docs/FEATURE_CONTRACTS.md`
6. `docs/DESIGN_SYSTEM.md`
7. `docs/THEME_EDITOR_CONTRACT.md`
8. `docs/PROJECT_CONTEXT.md`
9. `docs/MIGRATION_BLUEPRINT.md`
10. `docs/QA_CERTIFICATION.md`
11. `docs/DECISIONS.md`

Before editing `backend/`, rewards execution, webhooks, persistence, integrations, upload transport, or any privileged operation, at minimum read:

1. `docs/JILL_THEME_CONSTITUTION.md`
2. `docs/DOMAIN_OWNERSHIP.md`
3. `docs/FUNCTIONAL_ARCHITECTURE.md`
4. `docs/FEATURE_CONTRACTS.md`
5. the relevant domain-specific backend contract/document
6. `docs/QA_CERTIFICATION.md`
7. `docs/DECISIONS.md`

When migrating or comparing behavior from the current production JILL storefront, also read `docs/PLATFORM_AUDIT.md` before inspecting legacy theme code.

## Before writing code

Answer:

- What domain am I changing?
- What file is its canonical owner?
- Is this browser state, Shopify authority, backend authority, a command, a query, or an event?
- Does an existing implementation already satisfy part of this requirement?
- Would this create a second owner, selector, state machine, helper, setting, component, adapter or business rule?
- Can this be configuration instead of new code?
- If durable state changes, what makes retries idempotent?
- If multiple systems are involved, what is the failure/rollback strategy?
- What dependencies/regressions can this change affect?
- What obsolete code becomes removable?
- Which automated/manual certification gates apply?

If ownership is unclear, define/update `DOMAIN_OWNERSHIP.md` before implementation.

## Absolute Theme Core / platform prohibitions

- duplicates
- `!important`
- styling outside canonical CSS assets
- patch/override/fix/final/cleanup/polish architecture
- ghost UI or delayed cleanup
- dead/debug/temp code
- hidden legacy controls as compatibility owners
- duplicated product-family engines
- privileged business truth in theme presentation
- secrets/privileged credentials in browser/theme code
- durable commands without safe retry/idempotency semantics
- trusting webhooks as the only reconciliation path for financial/durable truth
- direct production-theme shortcuts while Theme Core is under construction

## Protected behaviors

- Existing JILL Product Options is a protected behavioral reference until Theme Core replacement certification.
- Custom-order, personalization and rewards behavior must follow `FEATURE_CONTRACTS.md` rather than historical implementation details.
- Existing production Rewards and Custom Order backends remain operational while clean ownership is extracted; do not casually rewrite them during unrelated Theme Core work.

## Required finish

A task is not complete until:

`implementation → housekeeping → repository/domain guards → applicable platform validation → contract/failure tests → visual/accessibility/Theme Editor certification when relevant → clean commit → verified checkpoint and durable handoff`

Do not work ahead into unrelated domains.