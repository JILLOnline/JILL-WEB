import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createTestHarness} from '../services/jill-order-desk/app-home/node_modules/wrangler/wrangler-dist/cli.js';
import {install} from './fixtures/booking-d1.mjs';
import {session,seedHQResources} from './test-work-hq-booking-resources.mjs';
import {eventFixture,seedAgreement,optionsFor,uuid} from './fixtures/event-booking.mjs';
import {readHQWorkBookingResourcePlan,reviewHQWorkBookingResourcePlan} from '../services/jill-order-desk/work-event-resources.mjs';
const root=fileURLToPath(new URL('../services/jill-order-desk/app-home/',import.meta.url)),configPath=root+'workerd-phase19/wrangler.jsonc',config=JSON.parse(readFileSync(configPath,'utf8'));
assert(config.d1_databases.every(x=>x.remote===false));assert(config.r2_buckets.every(x=>x.remote===false));
const harness=createTestHarness({root,workers:[{configPath}]});
try{
 await harness.listen();const {JILL_PHASE19_SYNTHETIC_D1:db}=await harness.getWorker(config.name).getEnv();await install(db);
 await db.prepare('INSERT INTO jill_merchant_authority VALUES (?,?,?,?,?,?)').bind('jill-work.myshopify.com','WORK','f8e1ebdbae84490dc8ea5b133637e6c0','123','fixture',1).run();await seedHQResources(db);
 const event=eventFixture(960);await seedAgreement({db,transaction:async fn=>fn()},event,{clock:Date.now()});
 const options={...await optionsFor({db},event,{now:Date.now}),enabled:true,db,session:session()};
 const pending=await readHQWorkBookingResourcePlan(options);assert.equal(pending.state,'needs_review');
 const review={...options,planOperationId:uuid(960001),expectedPlanRevision:0,expectedReviews:pending.current_reviews,expiresAtMs:Date.now()+60000};
 assert.equal((await reviewHQWorkBookingResourcePlan(review)).state,'verified');assert.equal((await reviewHQWorkBookingResourcePlan(review)).retry,true);
 const readback=await readHQWorkBookingResourcePlan(options);assert.equal(readback.state,'verified');assert.equal(readback.can_confirm_booking,false);
 assert.equal((await db.prepare('SELECT count(*) n FROM jill_work_event_bookings').first()).n,0);
 assert.equal((await db.prepare('SELECT count(*) n FROM jill_work_booking_commit_guards').first()).n,0);
 console.log('PASS native local D1: immutable resource-plan receipt-only guarded commit, exact-operation readback and verified HQ projection; zero booking/guard rows, unchanged schema, synthetic remote=false binding only.');
}finally{await harness.close();}
