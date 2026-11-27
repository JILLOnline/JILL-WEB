CREATE TABLE jill_work_request_folders (
  shop TEXT NOT NULL CHECK (shop='jill-work.myshopify.com'),
  folder_id TEXT NOT NULL CHECK (length(folder_id)=43 AND folder_id GLOB 'folder:*'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  revision INTEGER NOT NULL CHECK (revision > 0),
  last_operation_id TEXT NOT NULL,
  PRIMARY KEY (shop,folder_id),
  UNIQUE (shop,name COLLATE NOCASE)
) WITHOUT ROWID;

CREATE TABLE jill_work_request_folder_receipts (
  shop TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  folder_id TEXT NOT NULL,
  name TEXT NOT NULL,
  revision INTEGER NOT NULL,
  actor_staff_id TEXT NOT NULL,
  PRIMARY KEY (shop,operation_id)
) WITHOUT ROWID;

ALTER TABLE jill_work_request_archive_operations ADD COLUMN folder_destination TEXT;
