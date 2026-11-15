import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {mkdirSync,mkdtempSync} from 'node:fs';
import path from 'node:path';
import {inspectWorkEventAvailability,prepareWorkEventBookingCommand,reserveWorkEventBooking,readWorkEventBookingCalendar,confirmAuthorizedWorkEventBooking} from '../services/jill-order-desk/work-event-booking.mjs';
import {agreementHash,readAcceptedWorkQuoteForDraft} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {workEventQuoteSource} from '../backend/work-event-intake.mjs';
import {eventFixture,proofFor,openBookingStore,seedAgreement,optionsFor,authorize,NOW,SHOP,VENUES,uuid} from './fixtures/event-booking.mjs';
const min=60000,dayStart=Date.parse('2027-02-20T10:00:00Z'),dayEnd=Date.parse('2027-02-21T03:00:00Z');
async function commandFor(store,options){const mapped=workEventQuoteSource(options.eventProof,{nowMs:NOW});const accepted=await readAcceptedWorkQuoteForDraft({db:store.db,submissionId:mapped.submissionId,revision:1,operationId:options.acceptanceOperationId,readAuthorizedSource:async()=>mapped.source,nowMs:NOW});return prepareWorkEventBookingCommand(options,accepted,'123');}
if(!isMainThread){
 const store=openBookingStore(workerData.file),options=await optionsFor(store,workerData.event,workerData.extra),command=await commandFor(store,options);
 const preview=inspectWorkEventAvailability(command,await store.tx.readSnapshot());parentPort.postMessage({stage:'preview',state:preview.state});
 const barrier=new Int32Array(workerData.barrier);Atomics.wait(barrier,0,0);
 const result=await reserveWorkEventBooking(options);store.sqlite.close();parentPort.postMessage({stage:'result',result});parentPort.close();
}else{
 mkdirSync('node_modules/.booking-fixtures',{recursive:true});const folder=mkdtempSync('node_modules/.booking-fixtures/run-');let number=0;
 function fixture(){const file=path.resolve(folder,'case-'+(++number)+'.sqlite');const store=openBookingStore(file,{initialize:true});
  const windows=(venue='venue:a')=>[{start_ms:dayStart,end_ms:dayEnd,origin_venue_id:venue,destination_venue_id:venue}];
  for(const [id,kind,capacity,venue] of [['crew:one','crew',1],['crew:two','crew',1],['crew:three','crew',1],['equipment:pool','equipment',2],['venue:a','venue',10,'a'],['venue:b','venue',10,'b']]){
   const r={resource_id:id,kind,capacity,windows:windows(venue?'venue:'+venue:'venue:a'),unavailable:[],...(venue?{venue_sha256:agreementHash(VENUES[venue])}:{})};store.sqlite.prepare('INSERT INTO fixture_resources VALUES (?,?)').run(id,JSON.stringify(r));
  }
  for(const [from,to] of [['venue:a','venue:b'],['venue:b','venue:a']])for(const kind of ['crew','equipment'])store.sqlite.prepare('INSERT INTO fixture_travel(data) VALUES (?)').run(JSON.stringify({from_venue_id:from,to_venue_id:to,kind,duration_ms:30*min,valid_from_ms:dayStart,valid_to_ms:dayEnd}));
  return {store,file};
 }
 const count=store=>store.sqlite.prepare('SELECT count(*) n FROM fixture_bookings').get().n;
 const change=(store,id,fn)=>{const r=JSON.parse(store.sqlite.prepare('SELECT data FROM fixture_resources WHERE id=?').get(id).data);fn(r);store.sqlite.prepare('UPDATE fixture_resources SET data=? WHERE id=?').run(JSON.stringify(r),id);};
 async function seed(store,event,extra={}){await seedAgreement(store,event);return optionsFor(store,event,extra);}
 function worker(file,event,extra,barrier){
  const w=new Worker(new URL(import.meta.url),{workerData:{file,event,extra,barrier}});let previewResolve,resultResolve,errorReject;
  const preview=new Promise(r=>previewResolve=r),result=new Promise((r,j)=>{resultResolve=r;errorReject=j;});
  w.on('message',message=>{if(message.stage==='preview')previewResolve(message.state);else resultResolve(message.result);});w.on('error',errorReject);w.on('exit',code=>{if(code)errorReject(Error('Fixture worker exit '+code));});return {preview,result};
 }
 // Two independent connections see available previews, then serialize writes.
 let {store,file}=fixture();const e1=eventFixture(1),e2=eventFixture(2);await seedAgreement(store,e1);await seedAgreement(store,e2);
 const barrier=new SharedArrayBuffer(4),one=worker(file,e1,{},barrier),two=worker(file,e2,{},barrier);
 assert.deepEqual(await Promise.all([one.preview,two.preview]),['available','available']);Atomics.store(new Int32Array(barrier),0,1);Atomics.notify(new Int32Array(barrier),0,2);
 const race=await Promise.all([one.result,two.result]);assert.deepEqual(race.map(x=>x.state).sort(),['confirmed','conflicting']);assert.equal(count(store),1,'fresh conflict check and write share real SQLite write transaction');store.sqlite.close();
 // Same operation from independent connections returns one stable reservation.
 ({store,file}=fixture());const same=eventFixture(3);await seedAgreement(store,same);const barrier2=new SharedArrayBuffer(4),a=worker(file,same,{},barrier2),b=worker(file,same,{},barrier2);
 await Promise.all([a.preview,b.preview]);Atomics.store(new Int32Array(barrier2),0,1);Atomics.notify(new Int32Array(barrier2),0,2);
 const duplicated=await Promise.all([a.result,b.result]);assert(duplicated.every(x=>x.state==='confirmed'));assert.equal(duplicated[0].booking_id,duplicated[1].booking_id);assert.equal(duplicated.filter(x=>x.retry).length,1);assert.equal(count(store),1);store.sqlite.close();
 // Same-day separate slots and parallel separate crews remain legal.
 ({store}=fixture());const first=await seed(store,eventFixture(4));assert.equal((await reserveWorkEventBooking(first)).state,'confirmed');
 const parallel=await seed(store,eventFixture(5),{needs:[{resource_id:'crew:two',quantity:1},{resource_id:'venue:a',quantity:1}]});assert.equal((await reserveWorkEventBooking(parallel)).state,'confirmed');
 const later=await seed(store,eventFixture(6,60));assert.equal((await reserveWorkEventBooking(later)).state,'confirmed','half-open adjacent intervals are allowed without required buffers');
 assert.equal((await reserveWorkEventBooking({...first,setupMs:1})).state,'conflicting','changed terms cannot reuse original operation');
 const calendar=await readWorkEventBookingCalendar({storage:store,authorize});assert.equal(calendar.events.length,3);assert.equal(new Set(calendar.events.map(e=>e.booking_id)).size,3);store.sqlite.close();
 // Shared equipment capacities are quantities, not date-wide locks.
 ({store}=fixture());const equipmentNeeds=crew=>[{resource_id:crew,quantity:1},{resource_id:'venue:a',quantity:1},{resource_id:'equipment:pool',quantity:1}];
 for(const [n,crew,state] of [[7,'crew:one','confirmed'],[8,'crew:two','confirmed'],[9,'crew:three','conflicting']]){const o=await seed(store,eventFixture(n),{needs:equipmentNeeds(crew)});assert.equal((await reserveWorkEventBooking(o)).state,state);}assert.equal(count(store),2);store.sqlite.close();
 // Peak occupancy permits sharing with sequential, co-located commitments.
 ({store}=fixture());const half1=await seed(store,eventFixture(10,0,30),{needs:equipmentNeeds('crew:one')});const half2=await seed(store,eventFixture(11,30,30),{needs:equipmentNeeds('crew:two')});assert.equal((await reserveWorkEventBooking(half1)).state,'confirmed');assert.equal((await reserveWorkEventBooking(half2)).state,'confirmed');
 const spanning=await seed(store,eventFixture(12,0,60),{needs:equipmentNeeds('crew:three')});assert.equal((await reserveWorkEventBooking(spanning)).state,'confirmed','equipment checks peak concurrent demand, not sum of a whole day');store.sqlite.close();
 // Travel is verified and directional; a non-overlapping clock slot can conflict.
 ({store}=fixture());assert.equal((await reserveWorkEventBooking(await seed(store,eventFixture(13)))).state,'confirmed');const travel=await seed(store,eventFixture(14,80,60,'b'),{venueId:'venue:b',setupMs:10*min,teardownMs:10*min,needs:[{resource_id:'crew:one',quantity:1},{resource_id:'venue:b',quantity:1}]});assert.equal((await reserveWorkEventBooking(travel)).state,'conflicting');
 const enoughTravel=await seed(store,eventFixture(15,120,60,'b'),{venueId:'venue:b',setupMs:10*min,teardownMs:10*min,needs:[{resource_id:'crew:one',quantity:1},{resource_id:'venue:b',quantity:1}]});assert.equal((await reserveWorkEventBooking(enoughTravel)).state,'confirmed');store.sqlite.close();
 ({store}=fixture());const unknownTravel=await seed(store,eventFixture(16,0,60,'b'),{venueId:'venue:b',needs:[{resource_id:'crew:one',quantity:1},{resource_id:'venue:b',quantity:1}]});store.sqlite.exec('DELETE FROM fixture_travel');assert.equal((await reserveWorkEventBooking(unknownTravel)).state,'unavailable');assert.equal(count(store),0);store.sqlite.close();
 // Setup/breakdown, staff blackout and venue constraints are independently checked.
 ({store}=fixture());assert.equal((await reserveWorkEventBooking(await seed(store,eventFixture(17),{teardownMs:30*min}))).state,'confirmed');assert.equal((await reserveWorkEventBooking(await seed(store,eventFixture(18,80)))).state,'conflicting');store.sqlite.close();
 ({store}=fixture());let o=await seed(store,eventFixture(19));const c=await commandFor(store,o);change(store,'crew:one',r=>r.unavailable=[{start_ms:c.start_ms,end_ms:c.end_ms}]);assert.equal((await reserveWorkEventBooking(o)).state,'conflicting');store.sqlite.close();
 ({store}=fixture());o=await seed(store,eventFixture(20));change(store,'venue:a',r=>r.venue_sha256='b'.repeat(64));assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');store.sqlite.close();
 ({store}=fixture());change(store,'venue:a',r=>r.capacity=1);assert.equal((await reserveWorkEventBooking(await seed(store,eventFixture(21)))).state,'confirmed');assert.equal((await reserveWorkEventBooking(await seed(store,eventFixture(22),{needs:[{resource_id:'crew:two',quantity:1},{resource_id:'venue:a',quantity:1}]}))).state,'conflicting');store.sqlite.close();
 // Failed atomic write rolls back; lost COMMIT ACK recovers the spent operation.
 ({store}=fixture());o=await seed(store,eventFixture(23));store.failReceipt=true;assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.equal(count(store),0);assert.equal((await reserveWorkEventBooking(o)).state,'confirmed');store.sqlite.close();
 ({store}=fixture());o=await seed(store,eventFixture(24));store.loseCommitAck=true;assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.equal(count(store),1);assert.equal((await reserveWorkEventBooking(o)).retry,true);assert.equal(count(store),1);store.sqlite.close();
 // Neither inquiry/acceptance/PAID nor a stale source/quote is a confirmation gate.
 ({store}=fixture());o=await seed(store,eventFixture(25));assert.equal((await reserveWorkEventBooking({...o,verifyConfirmationGate:undefined,financialStatus:'PAID'})).state,'policy_unresolved');assert.equal(count(store),0);assert.deepEqual((await readWorkEventBookingCalendar({storage:store,authorize})).events,[]);
 assert.equal((await reserveWorkEventBooking({...o,eventProof:{...o.eventProof}})).state,'unavailable');store.sqlite.prepare('UPDATE jill_work_quote_heads SET revision=2').run();assert.equal((await reserveWorkEventBooking(o)).state,'unavailable');assert.equal(count(store),0);store.sqlite.close();
 // Calendar trusts confirmed canonical rows plus matching operation receipts only.
 ({store}=fixture());o=await seed(store,eventFixture(26));for(const state of ['inquiry','accepted','paid','cancelled'])store.sqlite.prepare('INSERT INTO fixture_bookings VALUES (?,?,?,?)').run(state,state,state,JSON.stringify({booking_id:state,state}));assert.deepEqual((await readWorkEventBookingCalendar({storage:store,authorize})).events,[]);
 store.sqlite.prepare('INSERT INTO fixture_bookings VALUES (?,?,?,?)').run('fake','fake','fake',JSON.stringify({booking_id:'fake',state:'confirmed'}));assert.equal((await readWorkEventBookingCalendar({storage:store,authorize})).state,'unavailable');assert.equal((await readWorkEventBookingCalendar({storage:store,authorize:async()=>({allowed:false})})).events,null);store.sqlite.close();
 // Canonical execution gate cannot be overridden by options; no storage touched.
 ({store}=fixture());let authCalls=0,storageCalls=0;const request=new Request('https://synthetic.invalid/merchant');const session={shop:SHOP,isOnline:true,scope:'',expires:new Date(Date.now()+3600000),onlineAccessInfo:{associated_user:{id:123,account_owner:true},associated_user_scope:''}};
 const disabled={enabled:true,request,db:store.db,authenticate:{admin:async()=>{authCalls++;return {session};}},storage:{transaction:async()=>{storageCalls++;throw Error('OFF');}},policy:{enabled:true},bookingEnabled:true};
 assert.equal((await confirmAuthorizedWorkEventBooking({...disabled,enabled:false})).state,'not_connected');assert.equal(authCalls,0);assert.equal((await confirmAuthorizedWorkEventBooking(disabled)).state,'policy_off');assert.equal(storageCalls,0);store.sqlite.close();
 console.log('PASS M6 booking availability: true competing SQLite connections recheck within confirmation transaction; crew/equipment peak limits, venue constraints, setup/teardown/directional travel, missing-proof denial, same-op races/retries, rollback/lost ACK, same-day sufficient capacity and confirmed-only calendar. Policy and provider execution OFF; positive gates/records are synthetic local fixtures only.');
}
