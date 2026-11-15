// Canonical source-only schema definitions; data only, never auto-applied.
export const WORK_BOOKING_DEPENDENCIES=Object.freeze([
 'jill_work_booking_facts','jill_work_event_bookings','jill_work_event_booking_receipts',
 'jill_work_quote_heads','jill_work_quote_publications','jill_work_quote_acceptances','jill_work_quote_decisions',
 'jill_work_commerce_intents','jill_work_commerce_links','jill_merchant_authority','jill_merchant_grants',
]);
const shop="CHECK(shop='jill-work.myshopify.com')";
const tables=[
 `CREATE TABLE jill_work_booking_epoch (shop TEXT PRIMARY KEY ${shop}, version INTEGER NOT NULL CHECK(version>=0 AND version<=9007199254740991))`,
 `CREATE TABLE jill_work_booking_facts (shop TEXT NOT NULL ${shop}, kind TEXT NOT NULL CHECK(kind IN ('crew','equipment','venue','travel')), fact_id TEXT NOT NULL, source_id TEXT NOT NULL, source_revision TEXT NOT NULL, verified_at_ms INTEGER NOT NULL, valid_from_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL, payload_sha256 TEXT NOT NULL, data_json TEXT NOT NULL CHECK(json_valid(data_json)), PRIMARY KEY(shop,kind,fact_id), CHECK(expires_at_ms>valid_from_ms))`,
 `CREATE TABLE jill_work_event_bookings (shop TEXT NOT NULL ${shop}, booking_id TEXT NOT NULL, request_id TEXT NOT NULL, operation_id TEXT NOT NULL, input_sha256 TEXT NOT NULL, gate_receipt_sha256 TEXT NOT NULL, record_json TEXT NOT NULL CHECK(json_valid(record_json)), PRIMARY KEY(shop,booking_id), UNIQUE(shop,request_id), UNIQUE(shop,operation_id), UNIQUE(shop,booking_id,input_sha256,gate_receipt_sha256), FOREIGN KEY(shop,request_id) REFERENCES jill_work_quote_acceptances(shop,submission_id), CHECK(json_extract(record_json,'$.state')='confirmed' AND json_extract(record_json,'$.booking_id')=booking_id AND json_extract(record_json,'$.operation_id')=operation_id AND json_extract(record_json,'$.input_sha256')=input_sha256 AND json_extract(record_json,'$.gate_receipt_sha256')=gate_receipt_sha256 AND json_extract(record_json,'$.command.shop')=shop AND json_extract(record_json,'$.command.booking_id')=booking_id AND json_extract(record_json,'$.command.operation_id')=operation_id AND json_extract(record_json,'$.command.request_id')=request_id))`,
 `CREATE TABLE jill_work_event_booking_receipts (shop TEXT NOT NULL ${shop}, operation_id TEXT NOT NULL, booking_id TEXT NOT NULL, input_sha256 TEXT NOT NULL, gate_receipt_sha256 TEXT NOT NULL, record_json TEXT NOT NULL CHECK(json_valid(record_json)), PRIMARY KEY(shop,operation_id), UNIQUE(shop,booking_id), FOREIGN KEY(shop,booking_id,input_sha256,gate_receipt_sha256) REFERENCES jill_work_event_bookings(shop,booking_id,input_sha256,gate_receipt_sha256), CHECK(json_extract(record_json,'$.state')='confirmed' AND json_extract(record_json,'$.operation_id')=operation_id AND json_extract(record_json,'$.booking_id')=booking_id AND json_extract(record_json,'$.input_sha256')=input_sha256 AND json_extract(record_json,'$.gate_receipt_sha256')=gate_receipt_sha256))`,
 `CREATE TABLE jill_work_booking_commit_guards (shop TEXT NOT NULL ${shop}, token TEXT PRIMARY KEY, valid INTEGER NOT NULL, CONSTRAINT jill_booking_snapshot_guard CHECK(valid=1))`,
];
const view=`CREATE VIEW jill_work_event_allocations AS SELECT b.shop,b.booking_id,b.request_id,json_extract(n.value,'$.resource_id') AS resource_id,json_extract(n.value,'$.quantity') AS quantity,json_extract(b.record_json,'$.command.start_ms')-json_extract(b.record_json,'$.command.setup_ms') AS start_ms,json_extract(b.record_json,'$.command.end_ms')+json_extract(b.record_json,'$.command.teardown_ms') AS end_ms FROM jill_work_event_bookings b,json_each(b.record_json,'$.command.needs') n WHERE json_extract(b.record_json,'$.state')='confirmed'`;
const triggers=WORK_BOOKING_DEPENDENCIES.flatMap(table=>['INSERT','UPDATE','DELETE'].map(action=>
 `CREATE TRIGGER jill_booking_epoch_${table}_${action.toLowerCase()} AFTER ${action} ON ${table} BEGIN UPDATE jill_work_booking_epoch SET version=version+1 WHERE shop='jill-work.myshopify.com'; END`));
for(const table of ['jill_work_event_bookings','jill_work_event_booking_receipts'])for(const action of ['UPDATE','DELETE'])triggers.push(
 `CREATE TRIGGER jill_booking_immutable_${table}_${action.toLowerCase()} BEFORE ${action} ON ${table} BEGIN SELECT RAISE(ABORT,'jill_booking_immutable'); END`);
triggers.push(`CREATE TRIGGER jill_booking_epoch_no_delete BEFORE DELETE ON jill_work_booking_epoch BEGIN SELECT RAISE(ABORT,'jill_booking_epoch_immutable'); END`);
triggers.push(`CREATE TRIGGER jill_booking_epoch_monotonic BEFORE UPDATE ON jill_work_booking_epoch WHEN NEW.shop!=OLD.shop OR NEW.version!=OLD.version+1 BEGIN SELECT RAISE(ABORT,'jill_booking_epoch_immutable'); END`);
export const WORK_BOOKING_D1_SQL=Object.freeze([...tables,`INSERT INTO jill_work_booking_epoch VALUES ('jill-work.myshopify.com',0)`,view,...triggers]);
// The exact schema, not merely trigger names, is checked again IN the batch.
export const WORK_BOOKING_D1_MANIFEST=Object.freeze([...tables,view,...triggers].map(sql=>{
 const m=/^CREATE (TABLE|VIEW|TRIGGER) ([a-z_]+)/.exec(sql);return Object.freeze({type:m[1].toLowerCase(),name:m[2],sql});
}));
