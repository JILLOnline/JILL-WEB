# Dependency-ordered M1–M5 source integration preparation

Baseline: `d98ecef49696a249757fca8fcba37b3c59df6e0b`. Source endpoint: `1c4368ea7634f38d6b44154520fa533512904be1`.

`manifest.json` records all 24 source/evidence commits in their actual linear dependency order: full commit/tree/parent IDs, exact changed files, deterministic binary-patch SHA256, evidence indexes and all 21 overlapping file owners. Baseline ancestry and single-parent sequence were checked. PR #209 request-actions.css has the identical baseline/end SHA256. No branch was merged or cherry-picked, and no integration candidate was created.

These accepted local branches already form one descendant chain. A future authorized isolated checkout of the exact endpoint reproduces its tracked source; combining branch tips or applying each branch's cumulative diff would duplicate changes. The manifest generator is in this evidence checkpoint; invoke it with the source endpoint, not its own documentation commit:

```sh
node scripts/prepare-local-source-integration.mjs 1c4368ea7634f38d6b44154520fa533512904be1
```

Generator is read-only: Git ancestry/tree/diff only, no runtime reads/network/branch mutation. This environment required approved sandbox escalation for Node spawning Git; no automatic approval rejection occurred. Output contains repository paths only and no machine identity, customer data or credentials.

Main conflict risk is reapplying overlapping work on agreement authority, source boundary, commerce bridge, merchant policy, shared tests and the integration plan. The ordered manifests identify each exact revision; do not choose a branch name as authority or copy dirty files. The primary handoff edits, original reconciled-reference staging helper and other uncommitted source remain excluded. The 0009 SQL remains an inert proposal; do not promote it into the 0003 migration packaging. Original baseline includes selected #209 and excludes #208; no PR selection changed.

The manifest lists independent validation commands and prerequisites for a future controlled candidate. Node 24/node:sqlite and locked HQ dependencies are required. For isolated Contact fixtures, install Preact 10.27.1/linkedom 0.18.12 and the HQ lockfile's esbuild into disposable validation tooling with lifecycle scripts disabled; resolve modules from that tooling, without changing application manifests/lockfiles. Prior ignored tooling/symlinks are not source dependencies. Geometry tests additionally require their documented local browser harness. No provider credentials required. This is a validation plan, not a claim that all historical checks were rerun or the combined candidate certified.

M0 IN PROGRESS. WORK/0003/authenticated acceptance HOLD. M1 accepted source corrections preserved; M2/M3 isolated Contact SOURCE READY/OFF; specific M4 quote/history packages SOURCE READY/OFF; M5 dispatch eligibility and native order query packages SOURCE READY/OFF, M5 overall IN PROGRESS. Next source dependency: existing Order reconciliation consumer must use the concrete verified read model, handle unavailable reads and reject late/concurrent Order-link conflicts. Provider execution remains unapproved.
