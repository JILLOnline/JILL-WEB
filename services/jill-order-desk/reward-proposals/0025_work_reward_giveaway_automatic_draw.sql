CREATE TABLE jill_work_reward_giveaway_automatic_draw (
  giveaway_id TEXT PRIMARY KEY REFERENCES jill_work_reward_giveaways(id),
  enabled_at INTEGER NOT NULL CHECK (enabled_at > 0),
  disabled_at INTEGER CHECK (disabled_at >= enabled_at),
  actor TEXT NOT NULL
) STRICT;
