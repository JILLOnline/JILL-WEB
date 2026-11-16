import assert from 'node:assert/strict';
import {normalizeWorkEventInquiry as normalize,workEventQuoteSource,WORK_EVENT_GUEST_CLAIM_TTL_MS} from '../backend/work-event-intake.mjs';
import {workRequestClaimDigest} from '../backend/work-request-claim.mjs';
import {freezeWorkQuote} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {publishAuthorizedWorkQuote} from '../services/jill-order-desk/work-quote-source-boundary.mjs';
import {frozen as productFixture,db,sql} from './fixtures/work-commerce.mjs';
import {createEventIntakeFixture,EVENT_FIXTURE_NOW as NOW} from './fixtures/event-intake.mjs';
const fixture=createEventIntakeFixture();
const {base,submit,claim,read,count,request,inquiry,code,uuid,SHOP,APP,A,B,secret,appSecret,eventSource}=fixture;
assert.equal((await submit(1,{enabled:false})).state,'not_connected');assert.equal(fixture.calls,0);
assert.equal((await submit(1,{claimTtlMs:60000})).state,'claim_expiry_policy_mismatch');assert.equal(fixture.calls,0);
assert.equal((await submit(1,{request:request(null,{proxy:false})})).state,'unavailable');assert.equal(fixture.calls,0);
const normalized=normalize(inquiry(1));assert.equal(normalized.requested.start_utc,'2027-02-20T21:00:00.000Z');
for(const change of [x=>x.requested.time_zone='Invalid/Zone',x=>x.requested.start_at='2027-02-30T16:00:00-05:00',x=>x.requested.end_at=x.requested.start_at,x=>x.venue.name='',x=>x.services=['unapproved_service'],x=>x.services=['balloons','balloons'],x=>x.owner_customer_gid=A,x=>x.requested.time_zone='Europe/London']){const input=inquiry(1);change(input);assert.throws(()=>normalize(input));}
const dst=inquiry(1);dst.requested={start_at:'2027-03-14T02:30:00-05:00',end_at:'2027-03-14T04:30:00-04:00',time_zone:'America/New_York'};assert.throws(()=>normalize(dst),'DST gap is not a valid local event time');
const fold=inquiry(1);fold.requested={start_at:'2027-11-07T01:15:00-04:00',end_at:'2027-11-07T01:45:00-05:00',time_zone:'America/New_York'};assert.equal(Date.parse(normalize(fold).requested.end_utc)-Date.parse(normalize(fold).requested.start_utc),90*60000);
const first=await submit(1);assert.equal(first.state,'received');assert.equal(first.request_id,inquiry(1).request_id);assert.equal(first.owner_customer_gid,null);assert.deepEqual(count(),{Submissions:1,CustomOrderOwners:0,CustomOrderEvents:1});
assert.throws(()=>workEventQuoteSource(first,{nowMs:fixture.clock}));
const before=count();assert.equal((await submit(1)).request_id,first.request_id);assert.deepEqual(count(),before);
const changed=inquiry(1);changed.venue.name='Different';assert.equal((await submit(1,{inquiry:changed})).state,'conflicting');assert.deepEqual(count(),before);
assert.equal((await claim(1,A,uuid(201),{request:request(A,{expired:true,proxy:false})})).state,'unavailable');
assert.equal((await claim(1,A,uuid(201),{claimToken:code(2)})).state,'claim_unverified');
const competed=await Promise.all([claim(1,A),claim(1,B,uuid(999))]);assert.equal(competed[0].state,'claimed');assert.equal(competed[1].state,'claim_unverified');assert.deepEqual(count(),{Submissions:1,CustomOrderOwners:1,CustomOrderEvents:2});
assert.equal((await claim(1,A)).state,'claimed');assert.deepEqual(count(),{Submissions:1,CustomOrderOwners:1,CustomOrderEvents:2});
assert.equal((await claim(1,A,uuid(998))).state,'claim_unverified','spent proof cannot authorize a new operation');
assert.equal((await read(1,B)).state,'unavailable','matching email is not owner authority');
const originalHash=first.record_sha256;const bound=await read(1,A);assert.equal(bound.state,'present');assert.equal(bound.record_sha256,originalHash);assert.equal(bound.source_revision,2);assert.equal(bound.inquiry.requested.start_utc,normalized.requested.start_utc);
assert.equal((await submit(1)).owner_customer_gid,null,'guest intake retry cannot disclose subsequent owner');
assert.throws(()=>workEventQuoteSource({...bound},{nowMs:fixture.clock}),'copied proof is not authority');
const quoteSource=workEventQuoteSource(bound,{nowMs:fixture.clock});assert.equal(quoteSource.submissionId,first.request_id);assert.equal(quoteSource.source.sha256,originalHash);assert.equal(quoteSource.event_context.venue.name,'Synthetic venue');
const t=productFixture.terms;
const calculation={shop:SHOP,customer_gid:A,currency:'USD',calculated_at_ms:fixture.clock,input_sha256:t.calculation_input_sha256,address_sha256:t.address_sha256,address:t.address,shipping_title:t.shipping_title,fulfillment:t.fulfillment,lines:t.lines,shipping_cents:t.totals.shipping_cents,tax_cents:t.totals.tax_cents,discount_cents:t.totals.discount_cents,total_cents:t.totals.total_cents,reward:t.reward};
const quoted=freezeWorkQuote({...quoteSource,revision:1,calculation,expiresAtMs:fixture.clock+3600000,nowMs:fixture.clock,staffId:'123'});
const merchantSession={shop:SHOP,isOnline:true,scope:'',expires:new Date(Date.now()+3600000),onlineAccessInfo:{associated_user:{id:123,account_owner:true},associated_user_scope:''}};
const authenticate={admin:async()=>({session:merchantSession})},merchantRequest=new Request('https://synthetic.invalid/merchant');
const eventBinding={requestKind:'event_service',eventAdapter:{...base,request:merchantRequest,authenticate,db,operationId:uuid(901)}};
await publishAuthorizedWorkQuote({enabled:true,request:merchantRequest,authenticate,db,frozen:quoted,operationId:uuid(1001),expectedRevision:0,sourceRevision:bound.source_revision,binding:eventBinding,now:()=>fixture.clock,makeNonce:base.makeNonce});
assert.equal(quoted.terms.submission_id,first.request_id);assert.equal(quoted.terms.source_sha256,originalHash);assert.equal(quoted.terms.customer_gid,A);
fixture.context.jillCustomOrderAppendEvent_(fixture.sheets.CustomOrderEvents,{event_id:uuid(1701),submission_id:inquiry(1).request_id,revision:3,customer_status:'reviewing',internal_status:'new',public_note:'',internal_note:'',evidence_ref:'',actor:'merchant:WORK',occurred_at:new Date(fixture.clock).toISOString(),source:'merchant_status_v1'});
assert.equal((await claim(1,A)).source_revision,2,'same-operation claim receipt retains original event revision');assert.equal((await read(1,A)).source_revision,3,'fresh source read reports current history revision');
// Claim expiry blocks NEW claims, but an exact completed operation remains recoverable.
await submit(2);fixture.clock+=WORK_EVENT_GUEST_CLAIM_TTL_MS+1;assert.equal((await claim(2)).state,'claim_unverified');assert.equal((await claim(1,A)).state,'claimed');assert.throws(()=>workEventQuoteSource(bound,{nowMs:fixture.clock+120000}));fixture.clock=NOW;
// Exact same secret is bound to a particular inquiry's identity.
assert.notEqual(workRequestClaimDigest(code(1),{requestId:inquiry(1).request_id,domain:'jill_work_event_claim_v1'}),workRequestClaimDigest(code(1),{requestId:inquiry(2).request_id,domain:'jill_work_event_claim_v1'}));
// Source write interruptions recover under the original request/op only.
fixture.fault={sheet:'Submissions',phase:'after'};assert.equal((await submit(3)).state,'unavailable');assert.equal((await submit(3)).state,'received');
fixture.fault={sheet:'CustomOrderEvents',phase:'after'};assert.equal((await submit(4)).state,'unavailable');assert.equal((await submit(4)).state,'received');
await submit(5);fixture.fault={sheet:'CustomOrderOwners',phase:'before'};assert.equal((await claim(5,A)).state,'unavailable');assert.equal((await claim(5,B,uuid(995))).state,'claim_unverified');assert.equal((await claim(5,A)).state,'claimed');
// Signed-in intake also recovers if raw request was saved before owner attachment.
fixture.fault={sheet:'CustomOrderOwners',phase:'before'};assert.equal((await submit(6,{request:request(A)})).state,'unavailable');assert.equal((await submit(6,{request:request(A)})).state,'received');assert.equal((await read(6,A)).state,'present');
// Lost ACK after real local commit never yields success until independent readback.
let lost=true;const lostTransport=async p=>{const r=await fixture.transport(p);if(lost&&p.action==='submit'&&p.mode==='execute'){lost=false;throw Error('lost ACK');}return r;};
assert.equal((await submit(7,{transport:lostTransport})).state,'unavailable');assert.equal((await submit(7)).state,'received');
let ackOnly=false;const noReadback=async p=>{if(ackOnly&&p.mode==='receipt')throw Error('unavailable readback');const r=await fixture.transport(p);if(p.mode==='execute')ackOnly=true;return r;};assert.equal((await submit(8,{transport:noReadback})).state,'unavailable');assert.equal((await submit(8)).state,'received');
// Tampered and replayed operation receipts fail closed.
fixture.tamper=r=>r?{...r,request_id:inquiry(2).request_id}:r;assert.equal((await read(1,A)).state,'unavailable');fixture.tamper=x=>x;
const stalePacket=fixture.packets.at(-1);fixture.clock+=120001;assert.equal(fixture.context.jillWorkEventInquiry_(JSON.parse(JSON.stringify(stalePacket))),null);fixture.clock=NOW;
const last=fixture.packets.at(-1);assert.equal(fixture.context.jillWorkEventInquiry_({...JSON.parse(JSON.stringify(last)),customer_gid:B}),null);
fixture.enabled=false;const offCount=count();assert.equal((await submit(9)).state,'unavailable');assert.deepEqual(count(),offCount);fixture.enabled=true;
fixture.locked=true;assert.equal((await submit(9)).state,'unavailable');fixture.locked=false;
await submit(10);assert.equal((await claim(10,A)).state,'claimed');const damaged=fixture.sheets.CustomOrderEvents.rows.find(r=>r[0]===uuid(210));damaged[9]='invalid';assert.equal((await claim(10,A)).state,'claim_unverified','unknown original claim timestamp is not proof of an unexpired operation');
const collision=inquiry(11);collision.operation_id=uuid(201);const beforeCollision=count();assert.equal((await submit(11,{inquiry:collision})).state,'conflicting');assert.deepEqual(count(),beforeCollision);
// Existing product guest ownership rule remains immutable; event claims do not weaken it.
assert.throws(()=>fixture.context.jillCustomOrderOwnerBind_('jill:product-guest',A,'{}',true),/ownership cannot change/);
for(const proof of [first,bound]){assert.equal(proof.can_confirm_booking,false);assert.equal(proof.can_create_calendar_event,false);assert.equal(proof.can_invoice,false);}
assert.doesNotMatch(JSON.stringify(bound),new RegExp(code(1)));assert.doesNotMatch(eventSource,/function doPost|CalendarApp|MailApp|insertSheet/);
sql.close();console.log('PASS event-service intake + exact-inquiry guest binding: date/IANA/offset/DST/venue/service validation; existing signed Google request/owner/history ledgers; immutable same-op retries and readback; account A/B, expired/replayed/competing claims, partial writes and lost responses; unchanged source hash/ID into canonical Quote Studio; no calendar, booking, provider or financial execution.');
