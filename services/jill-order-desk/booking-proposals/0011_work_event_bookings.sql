-- SOURCE ONLY: inert booking proposal; never auto-applied.
-- booking-statement
CREATE TABLE jill_work_booking_fact_reviews (shop TEXT NOT NULL CHECK(shop='jill-work.myshopify.com'), operation_id TEXT NOT NULL, input_sha256 TEXT NOT NULL, record_json TEXT NOT NULL CHECK(json_valid(record_json)), PRIMARY KEY(shop,operation_id));

-- booking-statement
CREATE TABLE jill_work_booking_epoch (shop TEXT PRIMARY KEY CHECK(shop='jill-work.myshopify.com'), version INTEGER NOT NULL CHECK(version>=0 AND version<=9007199254740991));

-- booking-statement
CREATE TABLE jill_work_booking_facts (shop TEXT NOT NULL CHECK(shop='jill-work.myshopify.com'), kind TEXT NOT NULL CHECK(kind IN ('crew','equipment','venue','travel')), fact_id TEXT NOT NULL, source_id TEXT NOT NULL, source_revision TEXT NOT NULL, verified_at_ms INTEGER NOT NULL, valid_from_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL, payload_sha256 TEXT NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)), PRIMARY KEY(shop,kind,fact_id), CHECK(expires_at_ms>valid_from_ms));

-- booking-statement
CREATE TABLE jill_work_event_bookings (shop TEXT NOT NULL CHECK(shop='jill-work.myshopify.com'), booking_id TEXT NOT NULL, request_id TEXT NOT NULL, operation_id TEXT NOT NULL, input_sha256 TEXT NOT NULL, gate_receipt_sha256 TEXT NOT NULL, record_json TEXT NOT NULL CHECK(json_valid(record_json)), PRIMARY KEY(shop,booking_id), UNIQUE(shop,request_id), UNIQUE(shop,operation_id), UNIQUE(shop,booking_id,input_sha256,gate_receipt_sha256), FOREIGN KEY(shop,request_id) REFERENCES jill_work_quote_acceptances(shop,submission_id), CHECK(json_extract(record_json,'$.state')='confirmed' AND json_extract(record_json,'$.booking_id')=booking_id AND json_extract(record_json,'$.operation_id')=operation_id AND json_extract(record_json,'$.input_sha256')=input_sha256 AND json_extract(record_json,'$.gate_receipt_sha256')=gate_receipt_sha256 AND json_extract(record_json,'$.command.shop')=shop AND json_extract(record_json,'$.command.booking_id')=booking_id AND json_extract(record_json,'$.command.operation_id')=operation_id AND json_extract(record_json,'$.command.request_id')=request_id));

-- booking-statement
CREATE TABLE jill_work_event_booking_receipts (shop TEXT NOT NULL CHECK(shop='jill-work.myshopify.com'), operation_id TEXT NOT NULL, booking_id TEXT NOT NULL, input_sha256 TEXT NOT NULL, gate_receipt_sha256 TEXT NOT NULL, record_json TEXT NOT NULL CHECK(json_valid(record_json)), PRIMARY KEY(shop,operation_id), UNIQUE(shop,booking_id), FOREIGN KEY(shop,booking_id,input_sha256,gate_receipt_sha256) REFERENCES jill_work_event_bookings(shop,booking_id,input_sha256,gate_receipt_sha256), CHECK(json_extract(record_json,'$.state')='confirmed' AND json_extract(record_json,'$.operation_id')=operation_id AND json_extract(record_json,'$.booking_id')=booking_id AND json_extract(record_json,'$.input_sha256')=input_sha256 AND json_extract(record_json,'$.gate_receipt_sha256')=gate_receipt_sha256));

-- booking-statement
CREATE TABLE jill_work_booking_commit_guards (shop TEXT NOT NULL CHECK(shop='jill-work.myshopify.com'), token TEXT PRIMARY KEY, valid INTEGER NOT NULL, CONSTRAINT jill_booking_snapshot_guard CHECK(valid=1));

-- booking-statement
INSERT INTO jill_work_booking_epoch VALUES ('jill-work.myshopify.com',0);

-- booking-statement
CREATE VIEW jill_work_event_allocations AS SELECT b.shop,b.booking_id,b.request_id,json_extract(n.value,'$.resource_id') AS resource_id,json_extract(n.value,'$.quantity') AS quantity,json_extract(b.record_json,'$.command.start_ms')-json_extract(b.record_json,'$.command.setup_ms') AS start_ms,json_extract(b.record_json,'$.command.end_ms')+json_extract(b.record_json,'$.command.teardown_ms') AS end_ms FROM jill_work_event_bookings b,json_each(b.record_json,'$.command.needs') n WHERE json_extract(b.record_json,'$.state')='confirmed';

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_agreement_evidence_insert AFTER INSERT ON jill_work_agreement_evidence BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_agreement_evidence_update AFTER UPDATE ON jill_work_agreement_evidence BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_agreement_evidence_delete AFTER DELETE ON jill_work_agreement_evidence BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_booking_fact_reviews_insert AFTER INSERT ON jill_work_booking_fact_reviews BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_booking_fact_reviews_update AFTER UPDATE ON jill_work_booking_fact_reviews BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_booking_fact_reviews_delete AFTER DELETE ON jill_work_booking_fact_reviews BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_booking_facts_insert AFTER INSERT ON jill_work_booking_facts BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_booking_facts_update AFTER UPDATE ON jill_work_booking_facts BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_booking_facts_delete AFTER DELETE ON jill_work_booking_facts BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_event_bookings_insert AFTER INSERT ON jill_work_event_bookings BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_event_bookings_update AFTER UPDATE ON jill_work_event_bookings BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_event_bookings_delete AFTER DELETE ON jill_work_event_bookings BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_event_booking_receipts_insert AFTER INSERT ON jill_work_event_booking_receipts BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_event_booking_receipts_update AFTER UPDATE ON jill_work_event_booking_receipts BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_event_booking_receipts_delete AFTER DELETE ON jill_work_event_booking_receipts BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_heads_insert AFTER INSERT ON jill_work_quote_heads BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_heads_update AFTER UPDATE ON jill_work_quote_heads BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_heads_delete AFTER DELETE ON jill_work_quote_heads BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_publications_insert AFTER INSERT ON jill_work_quote_publications BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_publications_update AFTER UPDATE ON jill_work_quote_publications BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_publications_delete AFTER DELETE ON jill_work_quote_publications BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_acceptances_insert AFTER INSERT ON jill_work_quote_acceptances BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_acceptances_update AFTER UPDATE ON jill_work_quote_acceptances BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_acceptances_delete AFTER DELETE ON jill_work_quote_acceptances BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_decisions_insert AFTER INSERT ON jill_work_quote_decisions BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_decisions_update AFTER UPDATE ON jill_work_quote_decisions BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_quote_decisions_delete AFTER DELETE ON jill_work_quote_decisions BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_commerce_intents_insert AFTER INSERT ON jill_work_commerce_intents BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_commerce_intents_update AFTER UPDATE ON jill_work_commerce_intents BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_commerce_intents_delete AFTER DELETE ON jill_work_commerce_intents BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_commerce_links_insert AFTER INSERT ON jill_work_commerce_links BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_commerce_links_update AFTER UPDATE ON jill_work_commerce_links BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_work_commerce_links_delete AFTER DELETE ON jill_work_commerce_links BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_merchant_authority_insert AFTER INSERT ON jill_merchant_authority BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_merchant_authority_update AFTER UPDATE ON jill_merchant_authority BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_merchant_authority_delete AFTER DELETE ON jill_merchant_authority BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_merchant_grants_insert AFTER INSERT ON jill_merchant_grants BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_merchant_grants_update AFTER UPDATE ON jill_merchant_grants BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_jill_merchant_grants_delete AFTER DELETE ON jill_merchant_grants BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END;

-- booking-statement
CREATE TRIGGER jill_booking_immutable_jill_work_event_bookings_update BEFORE UPDATE ON jill_work_event_bookings BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_immutable_jill_work_event_bookings_delete BEFORE DELETE ON jill_work_event_bookings BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_immutable_jill_work_event_booking_receipts_update BEFORE UPDATE ON jill_work_event_booking_receipts BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_immutable_jill_work_event_booking_receipts_delete BEFORE DELETE ON jill_work_event_booking_receipts BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_immutable_jill_work_booking_fact_reviews_update BEFORE UPDATE ON jill_work_booking_fact_reviews BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_immutable_jill_work_booking_fact_reviews_delete BEFORE DELETE ON jill_work_booking_fact_reviews BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_immutable_jill_work_agreement_evidence_update BEFORE UPDATE ON jill_work_agreement_evidence BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_immutable_jill_work_agreement_evidence_delete BEFORE DELETE ON jill_work_agreement_evidence BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_no_delete BEFORE DELETE ON jill_work_booking_epoch BEGIN SELECT RAISE(ABORT,'jill_booking_epoch_immutable'); END;

-- booking-statement
CREATE TRIGGER jill_booking_epoch_monotonic BEFORE UPDATE ON jill_work_booking_epoch WHEN NEW.shop!=OLD.shop OR NEW.version!=OLD.version+1 BEGIN SELECT RAISE(ABORT,'jill_booking_epoch_immutable'); END;
