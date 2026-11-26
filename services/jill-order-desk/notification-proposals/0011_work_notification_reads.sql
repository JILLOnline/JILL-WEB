-- Additive WORK-only read acknowledgements. No message bodies or recipients.
CREATE TABLE IF NOT EXISTS jill_work_notification_reads (
 shop TEXT NOT NULL CHECK (shop = 'jill-work.myshopify.com'),
 staff_id TEXT NOT NULL CHECK (length(staff_id) BETWEEN 1 AND 20
   AND substr(staff_id, 1, 1) GLOB '[1-9]' AND staff_id NOT GLOB '*[^0-9]*'),
 event_key TEXT NOT NULL CHECK (length(event_key) BETWEEN 12 AND 160),
 read_at_ms INTEGER NOT NULL CHECK (read_at_ms > 0),
 PRIMARY KEY (shop, staff_id, event_key)
);
