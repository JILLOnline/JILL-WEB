import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createTestHarness} from '../services/jill-order-desk/app-home/node_modules/wrangler/wrangler-dist/cli.js';
import {createWorkBookingD1Storage} from '../services/jill-order-desk/work-event-booking-d1.mjs';
import {reserveWorkEventBooking} from '../services/jill-order-desk/work-event-booking.mjs';
import {eventFixture,seedAgreement,optionsFor} from './fixtures/event-booking.mjs';
import {install,seedFacts,verifyFact} from './fixtures/booking-d1.mjs';
const root=fileURLToPath(new URL('../services/jill-order-desk/app-home/',import.meta.url)),configPath=root+'workerd-phase19/wrangler.jsonc';
const config=JSON.parse(readFileSync(configPath,'utf8'));
assert(config.d1_databases.every(x=>x.remote===false));assert(config.r2_buckets.every(x=>x.remote===false));
const harness=createTestHarness({root,workers:[{configPath}]});
try{
 await harness.listen();const {JILL_PHASE19_SYNTHETIC_D1:db}=await harness.getWorker(config.name).getEnv();
 await install(db);await seedFacts(db);
 const storage=createWorkBookingD1Storage({enabled:true,db,verifyFact});
 const seed=async(n,offset=0,store=storage)=>{const e=eventFixture(n,offset);await seedAgreement({db,transaction:async fn=>fn()},e,{clock:Date.now()});return optionsFor({db},e,{storage:store,now:Date.now});};
 const counts=async()=>Promise.all(['jill_work_event_bookings','jill_work_event_booking_receipts','jill_work_event_allocations','jill_work_booking_commit_guards'].map(t=>db.prepare('SELECT count(*) n FROM '+t).first().then(x=>x.n)));
 let o=await seed(201);assert.equal((await reserveWorkEventBooking(o)).state,'confirmed');assert.equal((await reserveWorkEventBooking(o)).retry,true);assert.deepEqual(await counts(),[1,1,2,0]);
 // Native D1 independently scheduled sessions compete for the same next slot.
 const a=await seed(202,120),b=await seed(203,120);const race=await Promise.all([reserveWorkEventBooking(a),reserveWorkEventBooking(b)]);assert.deepEqual(race.map(x=>x.state).sort(),['confirmed','conflicting']);
 // Fail a statement after booking insertion in the ACTUAL D1 batch.
 let mode='rollback',batches=0;
 const wrapped={withSession(value){const session=db.withSession(value);return {prepare:session.prepare.bind(session),async batch(statements){batches++;
  if(mode==='rollback')return session.batch([...statements.slice(0,2),session.prepare("INSERT INTO jill_work_event_booking_receipts VALUES ('wrong-shop','op','booking','input','gate','{}')"),...statements.slice(3)]);
  const result=await session.batch(statements);if(mode==='lost'){mode='normal';throw Error('synthetic lost native D1 acknowledgment');}return result;
 }};}};
 const guarded=createWorkBookingD1Storage({enabled:true,db:wrapped,verifyFact});o=await seed(204,240,guarded);const before=await counts();assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.deepEqual(await counts(),before);
 mode='lost';assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');const written=await counts(),attempts=batches;assert.equal(written[0],before[0]+1);assert.equal(written[3],0);assert.equal((await reserveWorkEventBooking(o)).retry,true);assert.equal(batches,attempts);
 console.log('PASS native local workerd D1: real schema/triggers, atomic guarded commit, independent sessions contention, statement-failure rollback and lost-ACK same-operation recovery. Synthetic local binding only; no provider execution.');
}finally{await harness.close();}
