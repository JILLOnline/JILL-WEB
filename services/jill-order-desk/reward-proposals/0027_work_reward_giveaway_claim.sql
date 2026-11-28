CREATE TABLE jill_work_reward_giveaway_claims (
  giveaway_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  claimed_at INTEGER NOT NULL CHECK (claimed_at > 0),
  PRIMARY KEY (giveaway_id,member_id),
  FOREIGN KEY (giveaway_id,member_id) REFERENCES jill_work_reward_giveaway_draw(giveaway_id,member_id)
) STRICT;
CREATE TRIGGER jill_work_reward_giveaway_claims_no_update
BEFORE UPDATE ON jill_work_reward_giveaway_claims BEGIN
  SELECT RAISE(ABORT,'immutable giveaway claim');
END;
CREATE TRIGGER jill_work_reward_giveaway_claims_no_delete
BEFORE DELETE ON jill_work_reward_giveaway_claims BEGIN
  SELECT RAISE(ABORT,'immutable giveaway claim');
END;
