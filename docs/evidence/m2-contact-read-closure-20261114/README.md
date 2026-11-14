# M2/M3 Contact transport dependency closure — SOURCE

Baseline: accepted local fixes through 280965d3934e13fe8d231e7866521e10af563406. Branch: jill/m2-contact-read-closure-20261114.

Finding: incomplete source integration, not an intentionally missing dependency or wrong path. Existing V2 imports the V1 thread URL, and existing SQLite/readback tests consume V1 public projections. The historical canonical thread reader (3175c68d) imports the ticket reader (7b6d2438); neither was included in this consolidated source. The intended contracts are established by historical implementation and current backend/public readback tests.

Implemented one dependency-closure improvement: restore both shared modules byte-for-byte from those historical commits. No replacement transport, duplicate URL owner, backend change or new Contact screen. DOMAIN_OWNERSHIP.md now explicitly records client transport versus server authorization owners. provenance.json records exact source/hash checks.

Ten affected tests ran once; all passed (tests.json contains exact stdout/stderr and exit results):
- New Contact transport test: V1/V2 import closure, default-OFF zero token/network reads (including V2 reply), fresh tokens, fixed endpoints, exact expected ID, private-field stripping, bounded list/thread, invalid/oversized/UTF-8/error responses and abort refusal.
- Existing Contact SQLite customer readback and V2 reply/readback: actual signed A/B/guest isolation, immutable claimed ownership, forged JWT refusal, operation replay/CAS and quota cases. Disposable in-memory SQLite only, no provider calls or real customer messages.
- Existing Contact account read, message bridge and Owner/customer reply projection checks.
- Existing Custom Order account-session/ownership, account-hub architecture and My JILL presentation checks.

Runtime flags, gateway/HQ authorization, existing eight-route registry, disabled Contact UI and Rewards v13 are untouched. No migrations, backend/SQL changes or source-level policy changes. Broader UI/build/visual suites were not repeated; prior accepted evidence is retained. No screenshot batches.

M2/M3 advance as SOURCE dependency closure only. Next dependency: review the separately existing Contact list/thread screen lane and its full source dependencies before considering any ninth-route integration; keep it OFF. Real signed installed-WORK A/B/guest commissioning and the 0003/0004/0005 migration-boundary conflict remain separate HOLD items. No UI/feature activation, merge, push, deploy, provider write or LIVE/KEEP operation.
