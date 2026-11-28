CREATE TABLE jill_work_reward_giveaways (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  prize TEXT NOT NULL,
  opens_at INTEGER NOT NULL CHECK (opens_at > 0),
  closes_at INTEGER NOT NULL CHECK (closes_at > opens_at),
  actor TEXT NOT NULL,
  required_tag TEXT NOT NULL,
  winner_count INTEGER NOT NULL CHECK (winner_count BETWEEN 1 AND 20),
  prize_kind TEXT NOT NULL CHECK (prize_kind IN ('manual','points','product')),
  prize_reference TEXT NOT NULL
) STRICT;

CREATE TABLE jill_work_reward_giveaway_entries (
  giveaway_id TEXT NOT NULL REFERENCES jill_work_reward_giveaways(id),
  member_id TEXT NOT NULL,
  entered_at INTEGER NOT NULL,
  PRIMARY KEY (giveaway_id,member_id)
) STRICT;

CREATE TABLE jill_work_reward_giveaway_draw (
  giveaway_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  drawn_at INTEGER NOT NULL,
  PRIMARY KEY (giveaway_id,member_id),
  FOREIGN KEY (giveaway_id,member_id) REFERENCES jill_work_reward_giveaway_entries(giveaway_id,member_id)
) STRICT;

CREATE TABLE jill_work_reward_giveaway_fulfillment (
  giveaway_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  fulfilled_at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  PRIMARY KEY (giveaway_id,member_id),
  FOREIGN KEY (giveaway_id,member_id) REFERENCES jill_work_reward_giveaway_draw(giveaway_id,member_id)
) STRICT;

CREATE TRIGGER jill_work_reward_giveaway_draw_no_update
BEFORE UPDATE ON jill_work_reward_giveaway_draw BEGIN
  SELECT RAISE(ABORT,'immutable giveaway draw');
END;

CREATE TRIGGER jill_work_reward_giveaway_draw_no_delete
BEFORE DELETE ON jill_work_reward_giveaway_draw BEGIN
  SELECT RAISE(ABORT,'immutable giveaway draw');
END;
