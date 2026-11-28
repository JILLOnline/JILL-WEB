CREATE TABLE jill_work_reward_giveaway_product_receipts (
  giveaway_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  order_id TEXT NOT NULL UNIQUE,
  variant_id TEXT NOT NULL,
  verified_at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  PRIMARY KEY (giveaway_id,member_id),
  FOREIGN KEY (giveaway_id,member_id) REFERENCES jill_work_reward_giveaway_claims(giveaway_id,member_id)
) STRICT;
CREATE TRIGGER jill_work_reward_giveaway_product_no_update
BEFORE UPDATE ON jill_work_reward_giveaway_product_receipts BEGIN
  SELECT RAISE(ABORT,'immutable product prize receipt');
END;
CREATE TRIGGER jill_work_reward_giveaway_product_no_delete
BEFORE DELETE ON jill_work_reward_giveaway_product_receipts BEGIN
  SELECT RAISE(ABORT,'immutable product prize receipt');
END;
