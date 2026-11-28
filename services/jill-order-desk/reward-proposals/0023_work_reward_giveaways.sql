CREATE TABLE jill_work_reward_giveaways (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  prize TEXT NOT NULL,
  closes_at INTEGER NOT NULL CHECK (closes_at > 0),
  actor TEXT NOT NULL,
  winner TEXT,
  drawn_at INTEGER,
  fulfilled_at INTEGER,
  CHECK ((winner IS NULL AND drawn_at IS NULL) OR (winner IS NOT NULL AND drawn_at >= closes_at)),
  CHECK (fulfilled_at IS NULL OR (drawn_at IS NOT NULL AND fulfilled_at >= drawn_at)),
  FOREIGN KEY (id,winner) REFERENCES jill_work_reward_giveaway_entries(giveaway_id,member_id)
) STRICT;

CREATE TABLE jill_work_reward_giveaway_entries (
  giveaway_id TEXT NOT NULL REFERENCES jill_work_reward_giveaways(id),
  member_id TEXT NOT NULL,
  entered_at INTEGER NOT NULL,
  PRIMARY KEY (giveaway_id,member_id)
) STRICT;
