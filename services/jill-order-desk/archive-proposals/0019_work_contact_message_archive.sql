-- Merchant organization only. Neither canonical request nor public history
-- is mutated. Apply through the separate WORK migration gate.
CREATE TABLE jill_work_contact_message_archive (
  shop TEXT NOT NULL CHECK(shop='jill-work.myshopify.com'),
  submission_id TEXT NOT NULL CHECK(length(submission_id) BETWEEN 12 AND 140),
  is_removed INTEGER NOT NULL CHECK(is_removed IN (0,1)),
  is_trashed INTEGER NOT NULL DEFAULT 0 CHECK(is_trashed IN (0,1)),
  folder TEXT NOT NULL DEFAULT 'inbox' CHECK(folder IN ('inbox','follow_up')),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 100),
  management_revision INTEGER NOT NULL CHECK(management_revision BETWEEN 1 AND 1000000),
  last_operation_id TEXT NOT NULL CHECK(length(last_operation_id) BETWEEN 40 AND 96),
  updated_by_staff_id TEXT NOT NULL CHECK(length(updated_by_staff_id) BETWEEN 1 AND 40),
  updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=1600000000000),
  PRIMARY KEY(shop,submission_id)
) WITHOUT ROWID;

CREATE TABLE jill_work_contact_message_archive_operations (
  shop TEXT NOT NULL CHECK(shop='jill-work.myshopify.com'),
  operation_id TEXT NOT NULL CHECK(length(operation_id) BETWEEN 40 AND 96),
  submission_id TEXT NOT NULL CHECK(length(submission_id) BETWEEN 12 AND 140),
  action TEXT NOT NULL CHECK(action IN ('remove','restore')),
  organization_action TEXT CHECK(organization_action IN ('trash','restore_trash','move_follow_up','move_inbox')),
  source_revision INTEGER NOT NULL CHECK(source_revision BETWEEN 1 AND 100),
  expected_management_revision INTEGER NOT NULL CHECK(expected_management_revision BETWEEN 0 AND 999999),
  committed_management_revision INTEGER NOT NULL CHECK(committed_management_revision=expected_management_revision+1),
  actor_staff_id TEXT NOT NULL CHECK(length(actor_staff_id) BETWEEN 1 AND 40),
  committed_at_ms INTEGER NOT NULL CHECK(committed_at_ms>=1600000000000),
  PRIMARY KEY(shop,operation_id)
) WITHOUT ROWID;
