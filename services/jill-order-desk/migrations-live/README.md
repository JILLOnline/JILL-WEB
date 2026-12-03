# LIVE D1 schema

These SQL migrations are only for the isolated jill-order-desk-live database. They are kept separate from migrations/, whose constraints target the WORK shop.

The existing LIVE database currently has this schema but no d1_migrations history table. The checked-in SQL was compared against the live SQLite schema; table, index, and trigger definitions match. No remote migration was run.

Before a future remote migration, verify the database ID in wrangler.live-staging.toml and confirm the owner explicitly approved the data operation.
