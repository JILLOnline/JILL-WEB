import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,createHmac} from 'node:crypto';
import vm from 'node:vm';
import {normalizeWorkEventInquiry as normalize,exchangeWorkEventInquiry as exchange,workEventQuoteSource} from '../backend/work-event-intake.mjs';
import {workRequestClaimDigest} from '../backend/work-request-claim.mjs';
import {freezeWorkQuote} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {publishAuthorizedWorkQuote} from '../services/jill-order-desk/work-quote-source-boundary.mjs';
import {frozen as productFixture,db,sql} from './fixtures/work-commerce.mjs';
const SHOP='jill-work.myshopify.com',APP='f8e1ebdbae84490dc8ea5b133637e6c0',A='gid://shopify/Customer/111',B='gid://shopify/Customer/222';
const secret='synthetic-event-gateway-secret-not-real-at-least-32',appSecret='different-synthetic-shopify-secret-at-least-32';
const NOW=1794744000000;let clock=NOW,nonce=0,calls=0,enabled=true,locked=false,fault=null,tamper=x=>x,packets=[];
const uuid=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const source=readFileSync('backend/google-apps-script/JILL_Custom_Order_Automation_REWARDS.gs','utf8');
function fn(name){const a=source.indexOf('function '+name+'('),b=source.indexOf('\nfunction ',a+1);assert(a>=0&&b>a,name);return source.slice(a,b);}
class Sheet{
 constructor(name,headers){this.name=name;this.rows=[headers];}
 getLastRow(){return this.rows.length;}
 getRange(row,col,count=1,width=1){return {getValues:()=>Array.from({length:count},(_,i)=>Array.from({length:width},(_,j)=>this.rows[row+i-1]?.[col+j-1]??''))};}
 appendRow(row){if(fault?.sheet===this.name&&fault.phase==='before'){fault=null;throw Error('synthetic interrupted write');}this.rows.push([...row]);if(fault?.sheet===this.name&&fault.phase==='after'){fault=null;throw Error('synthetic lost append acknowledgment');}}
}
const context={JILL_REWARDS_RUNTIME:'WORK',JILL_CUSTOM_ORDER_SANDBOX:true,JILL:{SHEET_ID:'synthetic',SHEET_NAME:'Submissions'},
 Date:class extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='JILL_WORK_EVENT_INTAKE_ENABLED'?(enabled?'true':'false'):k==='JILL_CUSTOM_ORDER_GATEWAY_SECRET'?secret:''})},
 LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true;},releaseLock(){locked=false;}})},
 Utilities:{computeHmacSha256Signature:(s,k)=>[...createHmac('sha256',k).update(s).digest()],computeDigest:(_algo,s)=>[...createHash('sha256').update(s).digest()],DigestAlgorithm:{SHA_256:'SHA_256'}},
 CacheService:{getScriptCache:()=>({remove(){}})},JILL_WORK_HQ_CACHE_KEY:'synthetic',
};
vm.createContext(context);
const headers=source.slice(source.indexOf('const HEADERS = ['),source.indexOf('];',source.indexOf('const HEADERS = ['))+2);
const workflow=source.slice(source.indexOf('const JILL_CUSTOM_WORKFLOW ='),source.indexOf('\n});',source.indexOf('const JILL_CUSTOM_WORKFLOW ='))+4);
const owners=source.slice(source.indexOf("const JILL_CUSTOM_OWNER_SHEET="),source.indexOf('function jillCustomOrderGatewayCustomerList_'));
vm.runInContext(headers+'\n'+workflow+'\n'+owners,context);
const sheets={Submissions:new Sheet('Submissions',Array.from(vm.runInContext('HEADERS',context))),CustomOrderOwners:new Sheet('CustomOrderOwners',Array.from(vm.runInContext('JILL_CUSTOM_OWNER_HEADERS',context))),CustomOrderEvents:new Sheet('CustomOrderEvents',Array.from(vm.runInContext('JILL_CUSTOM_WORKFLOW.HEADERS',context)))};
context.SpreadsheetApp={openById:id=>{assert.equal(id,'synthetic');return {getSheetByName:name=>sheets[name]??null,insertSheet(){throw Error('NO_NEW_SHEETS');}};},flush(){}};
for(const name of ['jillCustomOrderEventsFor_','jillCustomOrderAppendEvent_','jillWorkHqReadOnlySheet_','constantTimeEqual_','saveSubmission_','serializeValue_'])vm.runInContext(fn(name),context);
const eventSource=readFileSync('backend/google-apps-script/JILL_WORK_EVENT_INTAKE_SOURCE.gs','utf8');
assert.doesNotMatch(eventSource,/function doPost|insertSheet|MailApp|CalendarApp|draftOrder|UrlFetchApp/);vm.runInContext(eventSource,context);
const transport=async packet=>{calls++;packets.push(packet);const result=context.jillWorkEventInquiry_(JSON.parse(JSON.stringify(packet)));return tamper(JSON.parse(JSON.stringify(result)));};
const token=(user=A,expired=false)=>{const t=Math.floor(clock/1000),h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),p=Buffer.from(JSON.stringify({aud:APP,dest:SHOP,sub:user,iat:t-60,nbf:t-60,exp:expired?t-1:t+240,jti:'synthetic-event-session'})).toString('base64url');return h+'.'+p+'.'+createHmac('sha256',appSecret).update(h+'.'+p).digest('base64url');};
function request(user=null,{expired=false,proxy=true}={}){
 const params=new URLSearchParams({shop:SHOP,timestamp:String(Math.floor(clock/1000)),path_prefix:'/apps/jill-custom-order'});
 const canonical=[...params].map(([k,v])=>k+'='+v).sort().join('');params.set('signature',createHmac('sha256',appSecret).update(canonical).digest('hex'));
 return new Request('https://synthetic.invalid/event'+(proxy?'?'+params:''),{method:'POST',headers:user?{Authorization:'Bearer '+token(user,expired)}:{}});
}
const inquiry=n=>({version:1,request_kind:'event_service',request_id:'jill:event:'+uuid(n),operation_id:uuid(n+100),requested:{start_at:'2027-02-20T16:00:00-05:00',end_at:'2027-02-20T18:00:00-05:00',time_zone:'America/New_York'},venue:{name:'Synthetic venue',address:'1 Fixture Way',city:'Jacksonville',access_notes:'Loading dock'},services:['balloons','installation'],contact:{name:'Synthetic guest',email:'same-contact@example.invalid',phone:'',organization:''},notes:'Synthetic only'});
const code=n=>Buffer.alloc(32,n).toString('base64url');
const base={enabled:true,appSecret,secret,transport,rateLimit:async()=>true,now:()=>clock,makeNonce:()=>String(++nonce).padStart(32,'0'),claimTtlMs:60000};
const submit=(n,more={})=>exchange({...base,action:'submit',request:request(),inquiry:inquiry(n),claimToken:code(n),...more});
const claim=(n,user=A,op=uuid(n+200),more={})=>exchange({...base,action:'claim',request:request(user,{proxy:false}),requestId:inquiry(n).request_id,operationId:op,claimToken:code(n),...more});
const read=(n,user=A,more={})=>exchange({...base,action:'read',request:request(user,{proxy:false}),requestId:inquiry(n).request_id,operationId:uuid(n+300),...more});
const count=()=>Object.fromEntries(Object.entries(sheets).map(([k,s])=>[k,s.rows.length-1]));
assert.equal((await submit(1,{enabled:false})).state,'not_connected');assert.equal(calls,0);
assert.equal((await submit(1,{claimTtlMs:undefined})).state,'claim_expiry_policy_required');assert.equal(calls,0);
assert.equal((await submit(1,{request:request(null,{proxy:false})})).state,'unavailable');assert.equal(calls,0);
const normalized=normalize(inquiry(1));assert.equal(normalized.requested.start_utc,'2027-02-20T21:00:00.000Z');
for(const change of [x=>x.requested.time_zone='Invalid/Zone',x=>x.requested.start_at='2027-02-30T16:00:00-05:00',x=>x.requested.end_at=x.requested.start_at,x=>x.venue.name='',x=>x.services=['unapproved_service'],x=>x.services=['balloons','balloons'],x=>x.owner_customer_gid=A,x=>x.requested.time_zone='Europe/London']){const input=inquiry(1);change(input);assert.throws(()=>normalize(input));}
const dst=inquiry(1);dst.requested={start_at:'2027-03-14T02:30:00-05:00',end_at:'2027-03-14T04:30:00-04:00',time_zone:'America/New_York'};assert.throws(()=>normalize(dst),'DST gap is not a valid local event time');
const fold=inquiry(1);fold.requested={start_at:'2027-11-07T01:15:00-04:00',end_at:'2027-11-07T01:45:00-05:00',time_zone:'America/New_York'};assert.equal(Date.parse(normalize(fold).requested.end_utc)-Date.parse(normalize(fold).requested.start_utc),90*60000);
const first=await submit(1);assert.equal(first.state,'received');assert.equal(first.request_id,inquiry(1).request_id);assert.equal(first.owner_customer_gid,null);assert.deepEqual(count(),{Submissions:1,CustomOrderOwners:0,CustomOrderEvents:1});
assert.throws(()=>workEventQuoteSource(first,{nowMs:clock}));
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
assert.throws(()=>workEventQuoteSource({...bound},{nowMs:clock}),'copied proof is not authority');
const quoteSource=workEventQuoteSource(bound,{nowMs:clock});assert.equal(quoteSource.submissionId,first.request_id);assert.equal(quoteSource.source.sha256,originalHash);assert.equal(quoteSource.event_context.venue.name,'Synthetic venue');
const t=productFixture.terms;
const calculation={shop:SHOP,customer_gid:A,currency:'USD',calculated_at_ms:clock,input_sha256:t.calculation_input_sha256,address_sha256:t.address_sha256,address:t.address,shipping_title:t.shipping_title,fulfillment:t.fulfillment,lines:t.lines,shipping_cents:t.totals.shipping_cents,tax_cents:t.totals.tax_cents,discount_cents:t.totals.discount_cents,total_cents:t.totals.total_cents,reward:t.reward};
const quoted=freezeWorkQuote({...quoteSource,revision:1,calculation,expiresAtMs:clock+3600000,nowMs:clock,staffId:'123'});
const merchantSession={shop:SHOP,isOnline:true,scope:'',expires:new Date(Date.now()+3600000),onlineAccessInfo:{associated_user:{id:123,account_owner:true},associated_user_scope:''}};
const authenticate={admin:async()=>({session:merchantSession})},merchantRequest=new Request('https://synthetic.invalid/merchant');
const eventBinding={requestKind:'event_service',eventAdapter:{...base,request:merchantRequest,authenticate,db,operationId:uuid(901)}};
await publishAuthorizedWorkQuote({enabled:true,request:merchantRequest,authenticate,db,frozen:quoted,operationId:uuid(1001),expectedRevision:0,sourceRevision:bound.source_revision,binding:eventBinding,now:()=>clock,makeNonce:base.makeNonce});
assert.equal(quoted.terms.submission_id,first.request_id);assert.equal(quoted.terms.source_sha256,originalHash);assert.equal(quoted.terms.customer_gid,A);
context.jillCustomOrderAppendEvent_(sheets.CustomOrderEvents,{event_id:uuid(1701),submission_id:inquiry(1).request_id,revision:3,customer_status:'reviewing',internal_status:'new',public_note:'',internal_note:'',evidence_ref:'',actor:'merchant:WORK',occurred_at:new Date(clock).toISOString(),source:'merchant_status_v1'});
assert.equal((await claim(1,A)).source_revision,2,'same-operation claim receipt retains original event revision');assert.equal((await read(1,A)).source_revision,3,'fresh source read reports current history revision');
// Claim expiry blocks NEW claims, but an exact completed operation remains recoverable.
await submit(2);clock+=60001;assert.equal((await claim(2)).state,'claim_unverified');assert.equal((await claim(1,A)).state,'claimed');assert.throws(()=>workEventQuoteSource(bound,{nowMs:clock+120000}));clock=NOW;
// Exact same secret is bound to a particular inquiry's identity.
assert.notEqual(workRequestClaimDigest(code(1),{requestId:inquiry(1).request_id,domain:'jill_work_event_claim_v1'}),workRequestClaimDigest(code(1),{requestId:inquiry(2).request_id,domain:'jill_work_event_claim_v1'}));
// Source write interruptions recover under the original request/op only.
fault={sheet:'Submissions',phase:'after'};assert.equal((await submit(3)).state,'unavailable');assert.equal((await submit(3)).state,'received');
fault={sheet:'CustomOrderEvents',phase:'after'};assert.equal((await submit(4)).state,'unavailable');assert.equal((await submit(4)).state,'received');
await submit(5);fault={sheet:'CustomOrderOwners',phase:'before'};assert.equal((await claim(5,A)).state,'unavailable');assert.equal((await claim(5,B,uuid(995))).state,'claim_unverified');assert.equal((await claim(5,A)).state,'claimed');
// Signed-in intake also recovers if raw request was saved before owner attachment.
fault={sheet:'CustomOrderOwners',phase:'before'};assert.equal((await submit(6,{request:request(A)})).state,'unavailable');assert.equal((await submit(6,{request:request(A)})).state,'received');assert.equal((await read(6,A)).state,'present');
// Lost ACK after real local commit never yields success until independent readback.
let lost=true;const lostTransport=async p=>{const r=await transport(p);if(lost&&p.action==='submit'&&p.mode==='execute'){lost=false;throw Error('lost ACK');}return r;};
assert.equal((await submit(7,{transport:lostTransport})).state,'unavailable');assert.equal((await submit(7)).state,'received');
let ackOnly=false;const noReadback=async p=>{if(ackOnly&&p.mode==='receipt')throw Error('unavailable readback');const r=await transport(p);if(p.mode==='execute')ackOnly=true;return r;};assert.equal((await submit(8,{transport:noReadback})).state,'unavailable');assert.equal((await submit(8)).state,'received');
// Tampered and replayed operation receipts fail closed.
tamper=r=>r?{...r,request_id:inquiry(2).request_id}:r;assert.equal((await read(1,A)).state,'unavailable');tamper=x=>x;
const stalePacket=packets.at(-1);clock+=120001;assert.equal(context.jillWorkEventInquiry_(JSON.parse(JSON.stringify(stalePacket))),null);clock=NOW;
const last=packets.at(-1);assert.equal(context.jillWorkEventInquiry_({...JSON.parse(JSON.stringify(last)),customer_gid:B}),null);
enabled=false;const offCount=count();assert.equal((await submit(9)).state,'unavailable');assert.deepEqual(count(),offCount);enabled=true;
locked=true;assert.equal((await submit(9)).state,'unavailable');locked=false;
await submit(10);assert.equal((await claim(10,A)).state,'claimed');const damaged=sheets.CustomOrderEvents.rows.find(r=>r[0]===uuid(210));damaged[9]='invalid';assert.equal((await claim(10,A)).state,'claim_unverified','unknown original claim timestamp is not proof of an unexpired operation');
const collision=inquiry(11);collision.operation_id=uuid(201);const beforeCollision=count();assert.equal((await submit(11,{inquiry:collision})).state,'conflicting');assert.deepEqual(count(),beforeCollision);
// Existing product guest ownership rule remains immutable; event claims do not weaken it.
assert.throws(()=>context.jillCustomOrderOwnerBind_('jill:product-guest',A,'{}',true),/ownership cannot change/);
for(const proof of [first,bound]){assert.equal(proof.can_confirm_booking,false);assert.equal(proof.can_create_calendar_event,false);assert.equal(proof.can_invoice,false);}
assert.doesNotMatch(JSON.stringify(bound),new RegExp(code(1)));assert.doesNotMatch(eventSource,/function doPost|CalendarApp|MailApp|insertSheet/);
sql.close();console.log('PASS event-service intake + exact-inquiry guest binding: date/IANA/offset/DST/venue/service validation; existing signed Google request/owner/history ledgers; immutable same-op retries and readback; account A/B, expired/replayed/competing claims, partial writes and lost responses; unchanged source hash/ID into canonical Quote Studio; no calendar, booking, provider or financial execution.');
