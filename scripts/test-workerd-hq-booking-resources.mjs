import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createTestHarness} from '../services/jill-order-desk/app-home/node_modules/wrangler/wrangler-dist/cli.js';
import {install} from './fixtures/booking-d1.mjs';
import {session,seedHQResources} from './test-work-hq-booking-resources.mjs';
import {createHQWorkBookingStorage,editHQWorkBookingResource} from '../services/jill-order-desk/work-event-resources.mjs';
import {eventFixture,seedAgreement,optionsFor,uuid} from './fixtures/event-booking.mjs';
import {reserveWorkEventBooking} from '../services/jill-order-desk/work-event-booking.mjs';
const root=fileURLToPath(new URL('../services/jill-order-desk/app-home/',import.meta.url)),configPath=root+'workerd-phase19/wrangler.jsonc',config=JSON.parse(readFileSync(configPath,'utf8'));
assert(config.d1_databases.every(x=>x.remote===false));assert(config.r2_buckets.every(x=>x.remote===false));
const harness=createTestHarness({root,workers:[{configPath}]});
try{
 await harness.listen();const {JILL_PHASE19_SYNTHETIC_D1:db}=await harness.getWorker(config.name).getEnv();await install(db);
 await db.prepare('INSERT INTO jill_merchant_authority VALUES (?,?,?,?,?,?)').bind('jill-work.myshopify.com','WORK','f8e1ebdbae84490dc8ea5b133637e6c0','123','fixture',1).run();
 const records=await seedHQResources(db);const data=records[0],edit={enabled:true,db,session:session(),operationId:uuid(900001),kind:'crew',factId:data.resource_id,expectedRevision:1,data,reviewed:false,validFromMs:Date.now()-1000,expiresAtMs:Date.now()+3600000};
 let fail=true,hook=null;
 const wrapped={withSession(value){const client=db.withSession(value);return {prepare:client.prepare.bind(client),async batch(statements){if(hook)await hook();if(fail)return client.batch([...statements.slice(0,2),client.prepare("INSERT INTO jill_work_booking_fact_reviews VALUES ('wrong','bad','bad','{}')"),...statements.slice(3)]);return client.batch(statements);}};}};
 assert.equal((await editHQWorkBookingResource({...edit,db:wrapped})).state,'unavailable');assert.equal((await db.prepare('SELECT source_revision FROM jill_work_booking_facts WHERE kind=? AND fact_id=?').bind('crew',data.resource_id).first()).source_revision,'1','native failed receipt rolls back resource update');
 fail=false;const e=eventFixture(901);await seedAgreement({db,transaction:async fn=>fn()},e,{clock:Date.now()});const o=await optionsFor({db},e,{storage:createHQWorkBookingStorage({enabled:true,db:wrapped}),now:Date.now});
 let once=false;hook=async()=>{if(once)return;once=true;assert.equal((await editHQWorkBookingResource(edit)).state,'needs_review');};
 const raced=await reserveWorkEventBooking(o);assert(raced.review_issues.some(x=>x.reason==='record_needs_review'));assert.equal((await db.prepare('SELECT count(*) n FROM jill_work_event_bookings').first()).n,0);
 assert.equal((await db.prepare('SELECT count(*) n FROM jill_work_booking_commit_guards').first()).n,0);
 console.log('PASS native local D1 HQ resource writer: authorized review/fact atomicity, receipt-failure rollback, resource revision racing confirmation, guarded reevaluation and no stale booking. Existing synthetic remote=false bindings only.');
}finally{await harness.close();}
