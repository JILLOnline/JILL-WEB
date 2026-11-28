CREATE TABLE jill_work_reward_giveaway_point_awards (
  giveaway_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  operation_id TEXT NOT NULL UNIQUE,
  points INTEGER NOT NULL CHECK (points BETWEEN 1 AND 999999),
  actor TEXT NOT NULL,
  queued_at INTEGER NOT NULL CHECK (queued_at > 0),
  PRIMARY KEY (giveaway_id,member_id),
  FOREIGN KEY (giveaway_id,member_id) REFERENCES jill_work_reward_giveaway_claims(giveaway_id,member_id)
) STRICT;

CREATE TRIGGER jill_work_reward_giveaway_points_journal
AFTER INSERT ON jill_work_reward_giveaway_point_awards BEGIN
  INSERT INTO jill_work_reward_adjustments
    (shop,operation_id,member_id,revision,delta,reason,actor_staff_id,created_at_ms)
  SELECT 'jill-work.myshopify.com',NEW.operation_id,NEW.member_id,COALESCE(MAX(j.revision),0)+1,
    NEW.points,'Giveaway: ' || g.name,NEW.actor,NEW.queued_at
  FROM jill_work_reward_giveaways g
  LEFT JOIN jill_work_reward_adjustments j ON j.shop='jill-work.myshopify.com' AND j.member_id=NEW.member_id
  WHERE g.id=NEW.giveaway_id;
END;

CREATE TRIGGER jill_work_reward_giveaway_points_no_update
BEFORE UPDATE ON jill_work_reward_giveaway_point_awards BEGIN
  SELECT RAISE(ABORT,'immutable giveaway points award');
END;

CREATE TRIGGER jill_work_reward_giveaway_points_no_delete
BEFORE DELETE ON jill_work_reward_giveaway_point_awards BEGIN
  SELECT RAISE(ABORT,'immutable giveaway points award');
END;
