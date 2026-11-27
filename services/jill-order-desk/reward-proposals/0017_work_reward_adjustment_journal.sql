-- Source-only WORK proposal. A journal entry is an intent, not a wallet write.
CREATE TABLE jill_work_reward_adjustments (
  shop TEXT NOT NULL CHECK (shop = 'jill-work.myshopify.com'),
  operation_id TEXT NOT NULL CHECK (length(operation_id) BETWEEN 36 AND 80),
  member_id TEXT NOT NULL CHECK (length(member_id) BETWEEN 24 AND 43
    AND substr(member_id,1,23) = 'gid://shopify/Customer/'
    AND substr(member_id,24,1) GLOB '[1-9]'
    AND substr(member_id,24) NOT GLOB '*[^0-9]*'),
  revision INTEGER NOT NULL CHECK (revision BETWEEN 1 AND 2147483647),
  delta INTEGER NOT NULL CHECK (delta <> 0 AND delta BETWEEN -2147483647 AND 2147483647),
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 240),
  actor_staff_id TEXT NOT NULL CHECK (length(actor_staff_id) BETWEEN 1 AND 20
    AND actor_staff_id NOT GLOB '*[^0-9]*'),
  created_at_ms INTEGER NOT NULL CHECK (created_at_ms > 0),
  reverses TEXT CHECK (reverses IS NULL OR reverses <> operation_id),
  PRIMARY KEY (shop, operation_id),
  UNIQUE (shop, member_id, revision),
  UNIQUE (shop, reverses),
  FOREIGN KEY (shop,reverses) REFERENCES jill_work_reward_adjustments (shop,operation_id)
) STRICT;

CREATE TRIGGER jill_work_reward_adjustments_no_update
BEFORE UPDATE ON jill_work_reward_adjustments BEGIN
  SELECT RAISE(ABORT, 'immutable adjustment');
END;

-- A locally recorded application is a receipt of the canonical wallet result.
CREATE TABLE jill_work_reward_adjustment_applications (
  shop TEXT NOT NULL CHECK (shop = 'jill-work.myshopify.com'),
  operation_id TEXT NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  applied_at TEXT NOT NULL CHECK (length(applied_at) = 24),
  PRIMARY KEY (shop, operation_id),
  FOREIGN KEY (shop,operation_id) REFERENCES jill_work_reward_adjustments (shop,operation_id)
) STRICT;

CREATE TRIGGER jill_work_reward_adjustment_applications_no_update
BEFORE UPDATE ON jill_work_reward_adjustment_applications BEGIN
  SELECT RAISE(ABORT, 'immutable application');
END;

CREATE TRIGGER jill_work_reward_adjustment_applications_no_delete
BEFORE DELETE ON jill_work_reward_adjustment_applications BEGIN
  SELECT RAISE(ABORT, 'immutable application');
END;

CREATE TRIGGER jill_work_reward_adjustments_no_delete
BEFORE DELETE ON jill_work_reward_adjustments BEGIN
  SELECT RAISE(ABORT, 'immutable adjustment');
END;
