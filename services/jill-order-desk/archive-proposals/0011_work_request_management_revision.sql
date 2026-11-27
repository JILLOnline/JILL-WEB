-- Source-only follow-up for reliable individual and bulk archive commands.
-- Apply only through the separately approved WORK D1 migration gate.
ALTER TABLE jill_work_request_archive
  ADD COLUMN management_revision INTEGER NOT NULL DEFAULT 1
  CHECK(management_revision BETWEEN 1 AND 1000000);

ALTER TABLE jill_work_request_archive_operations
  ADD COLUMN expected_management_revision INTEGER NOT NULL DEFAULT 0
  CHECK(expected_management_revision BETWEEN 0 AND 1000000);

ALTER TABLE jill_work_request_archive_operations
  ADD COLUMN committed_management_revision INTEGER NOT NULL DEFAULT 1
  CHECK(committed_management_revision BETWEEN 1 AND 1000000);
