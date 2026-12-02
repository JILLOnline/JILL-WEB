# JILL-WEB agent instructions

## Plan each change end to end

Read the [Accounts finish plan](docs/JILL_WEB_ACCOUNTS_FINISH_PLAN.md) and [Delivery Dashboard #203](https://github.com/JILLOnline/JILL-WEB/issues/203) before starting. Use the milestone acceptance criteria as the baseline. Record changes to scope or sequencing on the dashboard with the owner's decision.

For each change, document the user outcome, affected HQ and My JILL journeys, authoritative data, permissions, dependencies, expected state transitions, failure and retry behavior, acceptance tests, release target, and rollback. For calculations, write worked examples before changing code. Prefer small, complete changes over broad partial implementations. Preserve working entry points and existing records.

## Release completed changes to WORK promptly

After each independently usable change passes its checks, commit the exact source, publish it to GitHub, and release the same revision to the verified WORK target in the same work cycle. Verify the running version and affected flow after release. Use the correct HQ Worker or My JILL Shopify account release path. For a cross-surface change, keep versions compatible during rollout and verify both ends. WORK is the standing release target. Production LIVE/KEEP and actions requiring separate authority, including real payments and destructive data changes, retain their own approval.

Before release, verify the target and source SHA, the relevant tests and permission boundaries, configuration or schema dependencies, and the rollback path. If a prerequisite fails, record the exact blocker and next action, then continue independent work. Never describe a local commit or passing fixture as a deployed or signed-in WORK result.

## Keep the checkpoint current

At start, meaningful checkpoints, blockers, and handoff, update the relevant milestone issue or PR. Record owner, completed and pending work, branch and full commit SHA, test results, local-only work, next action, and any release IDs with post-release evidence. Update Dashboard #203 when the shared baseline or a cross-workspace blocker changes. Keep customer data and secrets out of updates.

## Functionality before the visual pass

Finish and verify backend contracts, cross-account authorization, Rewards math and reconciliation, requests, two-way messages, and actionable notifications before starting the full redesign. Fix functional UX problems as part of the owning milestone. Keep purely visual work in the final milestone.
