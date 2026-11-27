CREATE TABLE jill_work_reward_campaign_distributions (
  shop TEXT NOT NULL CHECK (shop = 'jill-work.myshopify.com'),
  campaign_id TEXT NOT NULL,
  campaign_revision INTEGER NOT NULL,
  member_id TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  actor_staff_id TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points BETWEEN 1 AND 1000000),
  created_at_ms INTEGER NOT NULL,
  PRIMARY KEY (shop, campaign_id, member_id),
  UNIQUE (shop, operation_id),
  FOREIGN KEY (shop, campaign_id, campaign_revision)
    REFERENCES jill_work_reward_campaign_revisions (shop, campaign_id, revision)
) STRICT;

CREATE TRIGGER jill_work_reward_campaign_distribution_journal
AFTER INSERT ON jill_work_reward_campaign_distributions BEGIN
  INSERT INTO jill_work_reward_adjustments
    (shop,operation_id,member_id,revision,delta,reason,actor_staff_id,created_at_ms)
  SELECT NEW.shop,NEW.operation_id,NEW.member_id,COALESCE(MAX(j.revision),0)+1,
    NEW.points,'Campaign: ' || json_extract(c.definition,'$.name'),NEW.actor_staff_id,NEW.created_at_ms
  FROM jill_work_reward_campaign_revisions c
  LEFT JOIN jill_work_reward_adjustments j ON j.shop=NEW.shop AND j.member_id=NEW.member_id
  WHERE c.shop=NEW.shop AND c.campaign_id=NEW.campaign_id AND c.revision=NEW.campaign_revision;
END;

CREATE TRIGGER jill_work_reward_campaign_distributions_no_update
BEFORE UPDATE ON jill_work_reward_campaign_distributions BEGIN
  SELECT RAISE(ABORT, 'immutable campaign distribution');
END;

CREATE TRIGGER jill_work_reward_campaign_distributions_no_delete
BEFORE DELETE ON jill_work_reward_campaign_distributions BEGIN
  SELECT RAISE(ABORT, 'immutable campaign distribution');
END;

CREATE TABLE jill_work_reward_campaign_execution_status (
  shop TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN (
    'unconfirmed','revision_conflict','history_capacity','member_unverified',
    'operation_conflict','invalid_reversal','insufficient_points'
  )),
  attempted_at_ms INTEGER NOT NULL,
  PRIMARY KEY (shop, operation_id),
  FOREIGN KEY (shop, operation_id)
    REFERENCES jill_work_reward_campaign_distributions (shop, operation_id)
) STRICT;
