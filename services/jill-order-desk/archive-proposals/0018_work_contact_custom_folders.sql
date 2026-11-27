ALTER TABLE jill_work_contact_archive ADD COLUMN custom_folder_id TEXT
  CHECK (length(custom_folder_id)=43 AND custom_folder_id GLOB 'folder:*');

ALTER TABLE jill_work_contact_archive_operations ADD COLUMN folder_destination TEXT
  CHECK (length(folder_destination)=43 AND folder_destination GLOB 'folder:*');
