import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {createWorkBookingD1Storage} from '../services/jill-order-desk/work-event-booking-d1.mjs';
import {reserveWorkEventBooking,readWorkEventBookingCalendar} from '../services/jill-order-desk/work-event-booking.mjs';
import {WORK_BOOKING_D1_SQL} from '../services/jill-order-desk/work-event-booking-d1-schema.mjs';
import {eventFixture,seedAgreement,optionsFor} from './fixtures/event-booking.mjs';
import {sqliteD1,install,seedFacts,verifyFact,trustFixtureFacts} from './fixtures/booking-d1.mjs';
if(!isMainThread){
 const fixture=sqliteD1(workerData.file);await trustFixtureFacts(fixture.client);let ready=false;
 fixture.state.beforeBatch=async()=>{if(!ready){ready=true;parentPort.postMessage({stage:'ready'});Atomics.wait(new Int32Array(workerData.barrier),0,0);}};
 const storage=createWorkBookingD1Storage({enabled:true,db:fixture.client,verifyFact});const options=await optionsFor({db:fixture.client},workerData.event,{storage,now:Date.now,...workerData.extra});
 const result=await reserveWorkEventBooking(options);parentPort.postMessage({stage:'result',result,batches:fixture.state.batches});fixture.sql.close();parentPort.close();
}else{
 mkdirSync('node_modules/.booking-d1-fixtures',{recursive:true});const folder=mkdtempSync('node_modules/.booking-d1-fixtures/run-');let n=0;
 async function fixture(){const file=path.resolve(folder,'case-'+(++n)+'.sqlite'),f=sqliteD1(file);await install(f.client);await seedFacts(f.client);return {...f,file,storage:createWorkBookingD1Storage({enabled:true,db:f.client,verifyFact})};}
 const counts=f=>({bookings:f.sql.prepare('SELECT count(*) n FROM jill_work_event_bookings').get().n,receipts:f.sql.prepare('SELECT count(*) n FROM jill_work_event_booking_receipts').get().n,allocations:f.sql.prepare('SELECT count(*) n FROM jill_work_event_allocations').get().n,guards:f.sql.prepare('SELECT count(*) n FROM jill_work_booking_commit_guards').get().n});
 async function seed(f,event){await seedAgreement({db:f.client,transaction:async fn=>fn()},event,{clock:Date.now()});return optionsFor({db:f.client},event,{storage:f.storage,now:Date.now});}
 function child(f,event,barrier,extra={}){const w=new Worker(new URL(import.meta.url),{workerData:{file:f.file,event,barrier,extra}});let r1,r2,reject;
  const ready=new Promise(r=>r1=r),result=new Promise((r,j)=>{r2=r;reject=j;});w.on('message',m=>{if(m.stage==='ready')r1();else r2(m);});w.on('error',reject);w.on('exit',c=>{if(c)reject(Error('worker '+c));});return {ready,result};}
 const proposal=readFileSync('services/jill-order-desk/booking-proposals/0011_work_event_bookings.sql','utf8');assert(WORK_BOOKING_D1_SQL.every(s=>proposal.includes(s+';')));
 let calls=0;const off=createWorkBookingD1Storage({db:{withSession(){calls++;throw Error('OFF');}}});await assert.rejects(off.transaction(async()=>{}));assert.equal(calls,0);
 // Actual adapter, independent SQLite connections, same atomic D1 SQL batches.
 let f=await fixture(),e1=eventFixture(101),e2=eventFixture(102);await seed(f,e1);await seed(f,e2);
 let barrier=new SharedArrayBuffer(4),a=child(f,e1,barrier),b=child(f,e2,barrier);await Promise.all([a.ready,b.ready]);Atomics.store(new Int32Array(barrier),0,1);Atomics.notify(new Int32Array(barrier),0,2);
 let race=await Promise.all([a.result,b.result]);assert.deepEqual(race.map(x=>x.result.state).sort(),['confirmed','conflicting']);assert.deepEqual(counts(f),{bookings:1,receipts:1,allocations:2,guards:0});f.sql.close();
 f=await fixture();const same=eventFixture(103);await seed(f,same);barrier=new SharedArrayBuffer(4);a=child(f,same,barrier);b=child(f,same,barrier);await Promise.all([a.ready,b.ready]);Atomics.store(new Int32Array(barrier),0,1);Atomics.notify(new Int32Array(barrier),0,2);
 race=await Promise.all([a.result,b.result]);assert(race.every(x=>x.result.state==='confirmed'));assert.equal(race[0].result.booking_id,race[1].result.booking_id);assert.equal(race.filter(x=>x.result.retry).length,1);assert.equal(counts(f).bookings,1);f.sql.close();
 // Distinct same-day crews and later slots remain valid.
 f=await fixture();const first=await seed(f,eventFixture(104));assert.equal((await reserveWorkEventBooking(first)).state,'confirmed');
 const parallel=await seed(f,eventFixture(105));parallel.needs=[{resource_id:'crew:two',quantity:1},{resource_id:'venue:a',quantity:1}];assert.equal((await reserveWorkEventBooking(parallel)).state,'confirmed');
 const later=await seed(f,eventFixture(106,120));assert.equal((await reserveWorkEventBooking(later)).state,'confirmed');assert.equal((await readWorkEventBookingCalendar({storage:f.storage,authorize:first.authorize})).events.length,3);f.sql.close();
 // Error after staged booking insertion rolls back ALL allocations/receipt/epoch.
 f=await fixture();let o=await seed(f,eventFixture(107));const before=f.sql.prepare('SELECT version FROM jill_work_booking_epoch').get().version;f.state.failReceipt=true;assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.deepEqual(counts(f),{bookings:0,receipts:0,allocations:0,guards:0});assert.equal(f.sql.prepare('SELECT version FROM jill_work_booking_epoch').get().version,before);assert.equal((await reserveWorkEventBooking(o)).state,'confirmed');f.sql.close();
 f=await fixture();o=await seed(f,eventFixture(108));f.state.loseAck=true;assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.equal(counts(f).bookings,1);const batches=f.state.batches;assert.equal((await reserveWorkEventBooking(o)).retry,true);assert.equal(f.state.batches,batches,'lost ACK recovery performs no second write batch');f.sql.close();
 // Missing verifier, expired or forged source facts never become free capacity.
 for(const mode of ['missing','expired','tampered']){
  f=await fixture();o=await seed(f,eventFixture(109+['missing','expired','tampered'].indexOf(mode)));
  if(mode==='missing')o.storage=createWorkBookingD1Storage({enabled:true,db:f.client});
  if(mode==='expired')f.sql.prepare('UPDATE jill_work_booking_facts SET expires_at_ms=?').run(Date.now()-1);
  if(mode==='tampered')f.sql.prepare("UPDATE jill_work_booking_facts SET source_id='unapproved-source'").run();
  assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.equal(counts(f).bookings,0);f.sql.close();
 }
 // Schema/trigger drift cannot silently disable optimistic invalidation.
 f=await fixture();o=await seed(f,eventFixture(112));f.sql.exec('DROP TRIGGER jill_booking_epoch_jill_work_booking_facts_update');assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.equal(counts(f).bookings,0);f.sql.close();
 // DB time, not just a JS snapshot version, prevents expired facts at commit.
 f=await fixture();const fixed=Date.now(),row=f.sql.prepare("SELECT * FROM jill_work_booking_facts WHERE kind='crew' LIMIT 1").get();
 // Refresh through fixture verifier so the proof is genuine locally but short-lived.
 const {putFact}=await import('./fixtures/booking-d1.mjs');f.sql.prepare('DELETE FROM jill_work_booking_facts WHERE kind=? AND fact_id=?').run(row.kind,row.fact_id);await putFact(f.client,JSON.parse(row.data_json),{clock:fixed,expires:fixed+100});
 o=await seed(f,eventFixture(113));o.storage=createWorkBookingD1Storage({enabled:true,db:f.client,verifyFact,now:()=>fixed});f.state.beforeBatch=async()=>{await new Promise(r=>setTimeout(r,200));};assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.equal(counts(f).bookings,0);f.sql.close();
 console.log('PASS actual D1 booking adapter with independent SQLite clients: atomic final dependency/expiry guard, booking/allocation/receipt commit, same-day capacity, contention, same-operation race, rollback and lost-ACK readback; missing/stale/unverified facts and trigger drift deny. Production flags/sources remain OFF.');
}
