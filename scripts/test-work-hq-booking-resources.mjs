import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync} from 'node:fs';
import path from 'node:path';
import {sqliteD1,install} from './fixtures/booking-d1.mjs';
import {eventFixture,seedAgreement,optionsFor,VENUES,uuid} from './fixtures/event-booking.mjs';
import {createHQWorkBookingStorage,editHQWorkBookingResource,workBookingScheduleHash} from '../services/jill-order-desk/work-event-resources.mjs';
import {reserveWorkEventBooking,prepareWorkEventBookingCommand,confirmAuthorizedWorkEventBooking} from '../services/jill-order-desk/work-event-booking.mjs';
import {agreementHash} from '../services/jill-order-desk/work-quote-agreement.mjs';
const SHOP='jill-work.myshopify.com',APP='f8e1ebdbae84490dc8ea5b133637e6c0';
export const session=(id=123,owner=true)=>({shop:SHOP,isOnline:true,expires:new Date(Date.now()+3600000),onlineAccessInfo:{associated_user:{id,account_owner:owner},associated_user_scope:''}});
const start=Date.parse('2027-02-20T10:00:00Z'),end=Date.parse('2027-02-21T03:00:00Z');
const window=(origin='venue:a',destination=origin)=>({start_ms:start,end_ms:end,origin_venue_id:origin,destination_venue_id:destination});
const range={start_ms:start,end_ms:end};
let sequence=300000;
export async function seedHQResources(db,{location='venue:a',now=Date.now}={}){
 const records=[{kind:'crew',resource_id:'crew:one',capacity:1,windows:[window(location)],unavailable:[]},{kind:'equipment',resource_id:'equipment:pool',capacity:2,windows:[window(location)],unavailable:[]},...['a','b'].map(v=>({kind:'venue',resource_id:'venue:'+v,capacity:2,windows:[window('venue:'+v)],unavailable:[],venue_sha256:agreementHash(VENUES[v]),setup_windows:[range],teardown_windows:[range]}))];
 for(const data of records){const result=await editHQWorkBookingResource({enabled:true,db,session:{...session(),expires:new Date(Math.max(Date.now(),now())+3600000)},operationId:uuid(++sequence),kind:data.kind,factId:data.resource_id,expectedRevision:0,data,reviewed:true,validFromMs:now()-1000,expiresAtMs:now()+3600000,now});assert.equal(result.state,'reviewed');}
 return records;
}
// Native runner imports helpers without executing this SQLite test module.
if(process.argv[1]===new URL(import.meta.url).pathname){
 mkdirSync('node_modules/.hq-booking-fixtures',{recursive:true});const dir=mkdtempSync('node_modules/.hq-booking-fixtures/run-');let caseId=0;
 const opened=[];async function fixture(location){const file=path.resolve(dir,'case-'+(++caseId)+'.sqlite'),f=sqliteD1(file);opened.push(f.sql);await install(f.client);await f.client.prepare('INSERT INTO jill_merchant_authority VALUES (?,?,?,?,?,?)').bind(SHOP,'WORK',APP,'123','2026-11-15',1).run();const records=await seedHQResources(f.client,{location});return {...f,file,records,storage:createHQWorkBookingStorage({enabled:true,db:f.client})};}
 const edits=(f,data,more={})=>({enabled:true,db:f.client,session:session(),operationId:uuid(++sequence),kind:data.kind,factId:data.resource_id,expectedRevision:1,data,reviewed:true,validFromMs:Date.now()-1000,expiresAtMs:Date.now()+3600000,...more});
 async function options(f,n=401){const e=eventFixture(n),q=await seedAgreement({db:f.client,transaction:async fn=>fn()},e,{clock:Date.now()});const o=await optionsFor({db:f.client},e,{storage:f.storage,now:Date.now,setupMs:600000,teardownMs:600000,needs:[{resource_id:'crew:one',quantity:1},{resource_id:'equipment:pool',quantity:1},{resource_id:'venue:a',quantity:1}]});const command=prepareWorkEventBookingCommand(o,{terms:JSON.parse(q.json),hash:q.hash,operationId:e.acceptanceOperationId},'123');return {o,command};}
 async function travel(f,command){for(const kind of ['crew','equipment'])for(const [from,to] of [['venue:b','venue:a'],['venue:a','venue:b']]){
  const data={request_id:command.request_id,from_venue_id:from,to_venue_id:to,kind,base_duration_ms:600000,buffer_ms:300000,valid_from_ms:start,valid_to_ms:end,schedule_sha256:workBookingScheduleHash(command),dependencies:[{kind:'venue',fact_id:'venue:a',revision:1},{kind:'venue',fact_id:'venue:b',revision:1},{kind,fact_id:kind==='crew'?'crew:one':'equipment:pool',revision:1}]};
  const result=await editHQWorkBookingResource({enabled:true,db:f.client,session:session(),operationId:uuid(++sequence),kind:'travel',factId:`travel:${kind}:${from}:${to}`,expectedRevision:0,data,reviewed:true,validFromMs:Date.now()-1000,expiresAtMs:Date.now()+3600000});assert.equal(result.state,'reviewed');
 }}
 const reason=(r,s)=>assert(r.review_issues?.some(x=>x.reason===s),JSON.stringify(r));
 let reads=0;assert.equal((await editHQWorkBookingResource({db:{withSession(){reads++;}}})).state,'off');assert.equal(reads,0);
 let f=await fixture();let edit=edits(f,f.records[0]);assert.equal((await editHQWorkBookingResource({...edit,session:{...session(),isOnline:false}})).reason,'unauthenticated');assert.equal((await editHQWorkBookingResource({...edit,session:session(456,false)})).state,'denied');
 await f.client.prepare('INSERT INTO jill_merchant_grants (shop,staff_id,role,active,capabilities_json,issued_by_staff_id,version,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)').bind(SHOP,'456','production',1,'[]','123',1,'fixture','fixture').run();assert.equal((await editHQWorkBookingResource({...edit,session:session(456,false)})).state,'denied');
 await f.client.prepare('UPDATE jill_merchant_grants SET capabilities_json=? WHERE staff_id=?').bind('["booking.resources.manage"]','456').run();edit={...edit,session:session(456,false)};assert.equal((await editHQWorkBookingResource(edit)).state,'reviewed');assert.equal((await editHQWorkBookingResource(edit)).retry,true);assert.equal((await editHQWorkBookingResource({...edit,data:{...edit.data,capacity:0}})).reason,'operation_changed');assert.equal((await editHQWorkBookingResource(edits(f,f.records[0]))).reason,'revision_changed');
 let {o,command}=await options(f);assert.equal((await reserveWorkEventBooking(o)).state,'confirmed');
 await f.client.prepare('UPDATE jill_merchant_grants SET active=0 WHERE staff_id=?').bind('456').run();const blocked=await f.storage.transaction(tx=>tx.readSnapshot(command));assert(blocked.review_issues.some(x=>x.reason==='reviewer_authorization_changed'));
 f=await fixture();({o,command}=await options(f,402));edit=edits(f,f.records[0],{reviewed:false});assert.equal((await editHQWorkBookingResource(edit)).state,'needs_review');reason(await reserveWorkEventBooking(o),'record_needs_review');assert.equal((await editHQWorkBookingResource({...edit,operationId:uuid(++sequence),expectedRevision:2,reviewed:true})).state,'reviewed');assert.equal((await editHQWorkBookingResource(edit)).reason,'review_superseded');
 f=await fixture();({o,command}=await options(f,403));const clock=Date.now();assert.equal((await editHQWorkBookingResource(edits(f,f.records[0],{expiresAtMs:clock+5000}))).state,'reviewed');o.storage=createHQWorkBookingStorage({enabled:true,db:f.client,now:()=>clock+6000});reason(await reserveWorkEventBooking(o),'review_expired');
 f=await fixture();({o,command}=await options(f,404));const venue=f.records.find(x=>x.resource_id==='venue:a');assert.equal((await editHQWorkBookingResource(edits(f,{...venue,setup_windows:[]}))).state,'reviewed');reason(await reserveWorkEventBooking(o),'venue_setup_restricted');
 f=await fixture('venue:b');({o,command}=await options(f,405));reason(await reserveWorkEventBooking(o),'travel_review_missing');await travel(f,command);
 let snap=await f.storage.transaction(tx=>tx.readSnapshot(command));assert(snap.complete);assert.equal(snap.travel[0].duration_ms,900000,'approved buffer included');
 reason(await reserveWorkEventBooking({...o,setupMs:o.setupMs+1000}),'travel_schedule_changed');
 const moved={...f.records[0],windows:[window('venue:a')]};assert.equal((await editHQWorkBookingResource(edits(f,moved))).state,'reviewed');reason(await reserveWorkEventBooking(o),'travel_resource_changed');
 f=await fixture('venue:b');({o,command}=await options(f,406));await travel(f,command);assert.equal((await reserveWorkEventBooking(o)).state,'confirmed');
 // Independent resource-writer connection commits after snapshot, before final guard.
 f=await fixture();({o,command}=await options(f,407));const second=sqliteD1(f.file);opened.push(second.sql);let raced=false;
 f.state.beforeBatch=async()=>{if(raced)return;raced=true;const updated=await editHQWorkBookingResource({...edits(f,f.records[0],{reviewed:false}),db:second.client});assert.equal(updated.state,'needs_review');};
 const race=await reserveWorkEventBooking(o);reason(race,'record_needs_review');assert.equal(f.sql.prepare('SELECT count(*) n FROM jill_work_event_bookings').get().n,0);assert.equal(f.sql.prepare('SELECT count(*) n FROM jill_work_event_allocations').get().n,0);
 assert.equal((await confirmAuthorizedWorkEventBooking({enabled:true,db:f.client,session:session()})).state,'permission_denied');
 for(const db of opened)db.close();console.log('PASS HQ resource contract: Owner/explicit staff edits, denial/revocation, immutable review receipts and idempotent retries, expiry/supersession, venue setup restrictions, directional buffered travel, schedule/location invalidation, independent resource-update/confirmation race, zero stale reservations; execution OFF.');
}
