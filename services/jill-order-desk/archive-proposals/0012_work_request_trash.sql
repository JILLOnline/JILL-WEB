ALTER TABLE jill_work_request_archive ADD COLUMN is_trashed INTEGER NOT NULL DEFAULT 0
  CHECK (is_trashed IN (0, 1));

ALTER TABLE jill_work_request_archive_operations ADD COLUMN organization_action TEXT
  CHECK (organization_action IN ('trash', 'restore_trash', 'move_follow_up', 'move_inbox', 'move_folder'));

ALTER TABLE jill_work_request_archive ADD COLUMN folder TEXT NOT NULL DEFAULT 'inbox'
  CHECK (folder IN ('inbox', 'follow_up') OR (length(folder)=43 AND folder GLOB 'folder:*'));
