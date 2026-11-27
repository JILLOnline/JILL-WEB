CREATE TABLE jill_work_reward_campaign_revisions (
  shop TEXT NOT NULL CHECK (shop = 'jill-work.myshopify.com'),
  campaign_id TEXT NOT NULL CHECK (length(campaign_id) = 36),
  operation_id TEXT NOT NULL CHECK (length(operation_id) = 36),
  revision INTEGER NOT NULL CHECK (revision > 0),
  actor_staff_id TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL CHECK (created_at_ms > 0),
  definition TEXT NOT NULL CHECK (json_valid(definition)),
  PRIMARY KEY (shop, campaign_id, revision),
  UNIQUE (shop, operation_id)
) STRICT;

CREATE TRIGGER jill_work_reward_campaign_no_update
BEFORE UPDATE ON jill_work_reward_campaign_revisions BEGIN
  SELECT RAISE(ABORT, 'immutable campaign revision');
END;

CREATE TRIGGER jill_work_reward_campaign_no_delete
BEFORE DELETE ON jill_work_reward_campaign_revisions BEGIN
  SELECT RAISE(ABORT, 'immutable campaign revision');
END;
