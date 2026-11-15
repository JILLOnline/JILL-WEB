import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {sqliteD1,install} from './fixtures/booking-d1.mjs';
import {seedHQResources,session} from './test-work-hq-booking-resources.mjs';
import {eventFixture,seedAgreement,optionsFor,uuid} from './fixtures/event-booking.mjs';
import {readHQWorkBookingResourcePlan,reviewHQWorkBookingResourcePlan,editHQWorkBookingResource,createHQWorkBookingStorage} from '../services/jill-order-desk/work-event-resources.mjs';
import {prepareWorkEventBookingCommand,reserveWorkEventBooking} from '../services/jill-order-desk/work-event-booking.mjs';
mkdirSync('node_modules/.hq-plan-fixtures',{recursive:true});const dir=mkdtempSync('node_modules/.hq-plan-fixtures/run-');
const f=sqliteD1(dir+'/source.sqlite');await install(f.client);
await f.client.prepare('INSERT INTO jill_merchant_authority VALUES (?,?,?,?,?,?)').bind('jill-work.myshopify.com','WORK','f8e1ebdbae84490dc8ea5b133637e6c0','123','fixture',1).run();
const records=await seedHQResources(f.client),e=eventFixture(950),frozen=await seedAgreement({db:f.client,transaction:async fn=>fn()},e,{clock:Date.now()});
const options=await optionsFor({db:f.client},e,{storage:createHQWorkBookingStorage({enabled:true,db:f.client}),now:Date.now,setupMs:600000,teardownMs:600000,needs:[{resource_id:'crew:one',quantity:1},{resource_id:'equipment:pool',quantity:1},{resource_id:'venue:a',quantity:1}]});
const hq={...options,enabled:true,db:f.client,session:session()},reason=(r,s)=>assert(r.review_issues?.some(i=>i.reason===s),JSON.stringify(r));
const counts=()=>['jill_work_event_bookings','jill_work_event_booking_receipts','jill_work_event_allocations'].map(t=>f.sql.prepare('SELECT count(*) n FROM '+t).get().n);
const pending=await readHQWorkBookingResourcePlan(hq);reason(pending,'resource_plan_missing');assert.equal(pending.can_confirm_booking,false);
const review={...hq,planOperationId:uuid(950001),expectedPlanRevision:0,expectedReviews:pending.current_reviews,expiresAtMs:Date.now()+30000};
assert.equal((await reviewHQWorkBookingResourcePlan(review)).state,'verified');assert.equal((await reviewHQWorkBookingResourcePlan(review)).retry,true);
let result=await readHQWorkBookingResourcePlan(hq);assert.equal(result.state,'verified');assert.equal(result.plan_revision,1);assert.equal(result.availability,'available');assert.equal(result.can_create_calendar_event,false);assert.deepEqual(counts(),[0,0,0],'verified readback must not alter bookings');
assert.equal((await reviewHQWorkBookingResourcePlan({...review,expiresAtMs:review.expiresAtMs+1})).state,'conflicting');
// No SDK-verified online identity: no D1 access. Valid but ungranted staff cannot read.
let reads=0;const never={withSession(){reads++;throw Error('must not read');}};assert.equal((await readHQWorkBookingResourcePlan({...hq,db:never,session:null})).state,'denied');assert.equal(reads,0);assert.equal((await readHQWorkBookingResourcePlan({...hq,session:session(456,false)})).state,'denied');
// Canonical current-head advance supersedes the reviewed accepted revision.
f.sql.prepare('UPDATE jill_work_quote_heads SET revision=2').run();reason(await readHQWorkBookingResourcePlan(hq),'agreement_superseded');f.sql.prepare('UPDATE jill_work_quote_heads SET revision=1').run();
// Explicit HQ schedule/location changes never reuse the reviewed plan.
reason(await readHQWorkBookingResourcePlan({...hq,setupMs:hq.setupMs+1000}),'event_schedule_changed');reason(await readHQWorkBookingResourcePlan({...hq,venueId:'venue:b'}),'event_location_changed');
const crew=records[0],edit={enabled:true,db:f.client,session:session(),operationId:uuid(950002),kind:'crew',factId:crew.resource_id,expectedRevision:1,data:crew,reviewed:true,validFromMs:Date.now()-1000,expiresAtMs:Date.now()+3600000};
assert.equal((await editHQWorkBookingResource(edit)).state,'reviewed');result=await readHQWorkBookingResourcePlan(hq);reason(result,'resource_review_changed');assert.equal(result.state,'needs_review');assert.deepEqual(counts(),[0,0,0]);
const stale=await reserveWorkEventBooking(options);reason(stale,'resource_review_changed');assert.equal(stale.state,'unavailable');assert.deepEqual(counts(),[0,0,0],'stale readback cannot authorize reservation');
const rereview={...review,planOperationId:uuid(950003),expectedPlanRevision:1,expectedReviews:result.current_reviews};assert.equal((await reviewHQWorkBookingResourcePlan(rereview)).state,'verified');assert.equal((await readHQWorkBookingResourcePlan(hq)).plan_revision,2);reason(await reviewHQWorkBookingResourcePlan(review),'resource_plan_superseded');
reason(await readHQWorkBookingResourcePlan({...hq,now:()=>review.expiresAtMs+1}),'resource_plan_expired');
// An exact valid plan remains evidence inside the existing final transaction.
assert.equal((await reserveWorkEventBooking(options)).state,'confirmed');assert.deepEqual(counts(),[1,1,3]);
const c=prepareWorkEventBookingCommand(options,{terms:JSON.parse(frozen.json),hash:frozen.hash,operationId:e.acceptanceOperationId},'123');assert.equal(c.request_id,e.inquiry.request_id);
f.sql.close();console.log('PASS HQ agreement-bound plan: exact accepted match, immutable/idempotent review, superseded agreement, schedule/location and reviewed-resource changes, unauthorized read denial, explicit expiry, no booking on readback; stale plan blocks reservation and exact plan rechecks inside existing transaction. Local fixtures only.');
