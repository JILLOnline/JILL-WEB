CREATE TABLE jill_work_reward_level_revisions (
  shop TEXT NOT NULL CHECK (shop = 'jill-work.myshopify.com'),
  revision INTEGER NOT NULL CHECK (revision > 0),
  operation_id TEXT NOT NULL CHECK (length(operation_id) = 36),
  actor_staff_id TEXT NOT NULL,
  levels TEXT NOT NULL CHECK (json_valid(levels)),
  PRIMARY KEY (shop, revision),
  UNIQUE (shop, operation_id)
) STRICT;

CREATE TRIGGER jill_work_reward_levels_no_update
BEFORE UPDATE ON jill_work_reward_level_revisions BEGIN
  SELECT RAISE(ABORT, 'immutable Rewards Levels revision');
END;

CREATE TRIGGER jill_work_reward_levels_no_delete
BEFORE DELETE ON jill_work_reward_level_revisions BEGIN
  SELECT RAISE(ABORT, 'immutable Rewards Levels revision');
END;
