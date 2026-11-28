CREATE TABLE jill_work_reward_giveaway_publication (
  giveaway_id TEXT PRIMARY KEY REFERENCES jill_work_reward_giveaways(id),
  published_at INTEGER NOT NULL,
  actor TEXT NOT NULL
) STRICT;
