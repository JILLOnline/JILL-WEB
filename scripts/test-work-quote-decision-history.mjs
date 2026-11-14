import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,createHmac} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
import {freezeWorkQuote,publishWorkQuote,recordWorkQuoteDecision,readOwnedWorkQuote,agreementHash,normalizeWorkQuoteAddress,
 reconcileWorkQuoteDecisionHistory as reconcile} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {exchangeWorkQuoteDecisionHistory as exchange} from '../services/jill-order-desk/work-quote-decision-history.mjs';
import {reconcileAuthorizedWorkQuoteDecisionHistory as authorized} from '../services/jill-order-desk/work-quote-source-boundary.mjs';
import {inspectWorkQuotePreflight} from '../services/jill-order-desk/work-quote-preflight-view.mjs';
const SHOP='jill-work.myshopify.com',GID='gid://shopify/Customer/111',OTHER='gid://shopify/Customer/222';
const NOW=1794657600000,SECRET='synthetic-history-signing-secret-not-a-credential';
let clock=NOW,enabled=true,nonce=0,transportCalls=0;
const now=()=>clock,makeNonce=()=>String(++nonce).padStart(32,'0');
const headers=['event_id','submission_id','revision','customer_status','internal_status','public_note','internal_note','evidence_ref','actor','occurred_at','source'];
class Sheet{constructor(rows){this.rows=rows;}getLastRow(){return this.rows.length;}
 appendRow(row){this.rows.push([...row]);}getRange(row,col,count=1,width=1){return {getValues:()=>
  Array.from({length:count},(_,i)=>Array.from({length:width},(_,j)=>this.rows[row+i-1]?.[col+j-1]??''))};}}
const sheets={Owners:new Sheet([['submission_id','owner_gid','payload_sha256','bound_at']]),
 Intake:new Sheet([['submission_id','raw_payload','submitted_at']]),CustomOrderEvents:new Sheet([headers])};
const gs=readFileSync('backend/google-apps-script/JILL_Custom_Order_Automation_REWARDS.gs','utf8');
const slice=(start,end)=>{const a=gs.indexOf(start),b=gs.indexOf(end,a+start.length);assert(a>=0&&b>a);return gs.slice(a,b);};
const historySource=readFileSync('backend/google-apps-script/JILL_WORK_QUOTE_DECISION_HISTORY_SOURCE.gs','utf8');
assert.doesNotMatch(historySource,/function doPost|insertSheet|MailApp\.|CalendarApp\.|draftOrderCreate/);
const context={JILL_REWARDS_RUNTIME:'WORK',JILL_CUSTOM_ORDER_SANDBOX:true,
 JILL:{SHEET_ID:'synthetic',SHEET_NAME:'Intake'},HEADERS:sheets.Intake.rows[0],
 JILL_CUSTOM_OWNER_SHEET:'Owners',JILL_CUSTOM_OWNER_HEADERS:sheets.Owners.rows[0],
 JILL_CUSTOM_WORKFLOW:{EVENTS_SHEET:'CustomOrderEvents',HEADERS:headers,STATUSES:['received','reviewing'],INTERNAL:['new']},
 Date:class extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='JILL_WORK_QUOTE_DECISION_HISTORY_ENABLED'?(enabled?'true':'false'):SECRET})},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
 SpreadsheetApp:{openById:()=>({getSheetByName:name=>sheets[name]??null}),flush(){}},
 CacheService:{getScriptCache:()=>({remove(){}})},JILL_WORK_HQ_CACHE_KEY:'synthetic',
 Utilities:{computeHmacSha256Signature:(msg,key)=>[...createHmac('sha256',key).update(msg).digest()],
  computeDigest:(_algorithm,msg)=>[...createHash('sha256').update(msg).digest()],DigestAlgorithm:{SHA_256:'sha256'}},
 constantTimeEqual_:(a,b)=>a===b,
 jillCustomOrderAccountSummary_:()=>({items:[],date_needed:'',fulfillment:''}),
};
vm.createContext(context);
vm.runInContext([
 slice('function jillWorkHqReadOnlySheet_','function jillWorkHqCanonicalList_'),
 slice('function jillCustomOrderEventsFor_','function jillCustomOrderEnsureReceived_'),
 slice('function jillCustomOrderOwnerHash_','function jillCustomOrderOwnersSheet_'),
 slice('function jillCustomOrderPublicThread_','function jillWorkCustomerReply_'),historySource,
].join('\n'),context);
const history=id=>context.jillCustomOrderEventsFor_(sheets.CustomOrderEvents,id);
const transport=async request=>{transportCalls++;return structuredClone(context.jillWorkQuoteDecisionHistory_(JSON.parse(JSON.stringify(request))));};
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync('services/jill-order-desk/quote-proposals/0009_work_quote_agreements.sql','utf8'));
let ownerAvailable=true;
const db={prepare(text){return {bind(...values){return {
 first:async()=>text.includes('FROM jill_merchant_authority')?(ownerAvailable?{shop:SHOP,environment:'WORK',app_client_id:'f8e1ebdbae84490dc8ea5b133637e6c0',owner_staff_id:'123'}:null):
  text.includes('FROM jill_merchant_grants')?null:sql.prepare(text).get(...values)??null,
 execute:()=>sql.prepare(text).run(...values),
};}};},async batch(statements){sql.exec('BEGIN');try{const rows=statements.map(x=>x.execute());sql.exec('COMMIT');return rows;}
 catch(error){sql.exec('ROLLBACK');throw error;}}};
const address=normalizeWorkQuoteAddress({address1:'1 Synthetic Way',city:'Test',zip:'32218',countryCode:'US'});
const calculation={shop:SHOP,customer_gid:GID,currency:'USD',input_sha256:'b'.repeat(64),
 address_sha256:agreementHash(address),address,shipping_title:'Pickup',calculated_at_ms:NOW,
 lines:[{variant_id:'gid://shopify/ProductVariant/111',quantity:1,subtotal_cents:1000,options:'Synthetic'}],
 fulfillment:'pickup',shipping_cents:0,tax_cents:0,discount_cents:0,total_cents:1000};
const op=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const sources=new Map();
async function fixture(name,decision,index){
 const id='jill:history-'+name,submitted='2026-11-14T12:00:00.000Z';
 const raw=JSON.stringify({version:1,operation:'custom_order.submit',submission_id:id,submitted_at:submitted,
  items:[{title:'Synthetic',quantity:1}],customer:{email:'PRIVATE@invalid.test'}});
 const hash=createHash('sha256').update(raw).digest('hex');sources.set(id,{customer_gid:GID,sha256:hash});
 sheets.Owners.appendRow([id,GID,hash,submitted]);sheets.Intake.appendRow([id,raw,submitted]);
 for(let revision=1;revision<=3;revision++)sheets.CustomOrderEvents.appendRow(headers.map(k=>({
  event_id:name+'-'+revision,submission_id:id,revision,customer_status:'received',internal_status:'new',
  public_note:'',internal_note:'PRIVATE STAFF NOTE',actor:'system',occurred_at:submitted,source:'intake',
 })[k]??''));
 const source={...sources.get(id),revision:3};
 const frozen=freezeWorkQuote({submissionId:id,revision:1,source,calculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'});
 await publishWorkQuote({db,frozen,operationId:op(index),expectedRevision:0,readAuthorizedSource:async()=>source,now});
 await recordWorkQuoteDecision({db,submissionId:id,operationId:op(index+100),revision:1,hash:frozen.hash,decision,
  identity:{shop:SHOP,customerGid:GID},readOwnedSource:async()=>source,nowMs:NOW});
 return {id,frozen,decision,operation:op(index+100)};
}
const args=f=>({enabled:true,db,submissionId:f.id,quoteRevision:1,operationId:f.operation,
 readAuthorizedSource:async()=>({...sources.get(f.id),revision:history(f.id).length}),transport,secret:SECRET,now,makeNonce});
const accepted=await fixture('accept','accept',1);
const count=transportCalls;assert.equal((await reconcile({...args(accepted),enabled:false,project:true})).state,'not_enabled');assert.equal(count,transportCalls);
assert.equal((await reconcile(args(accepted))).state,'pending');assert.equal(history(accepted.id).length,3);
// Commit succeeded but ACK was lost. A remounted read-only ACK + independent
// signed receipt recover confirmation without another append or local cache.
const lostAck=await reconcile({...args(accepted),project:true,transport:async request=>{
 const result=await transport(request);if(request.mode==='project')throw Error('lost ACK');return result;}});
assert.equal(lostAck.state,'pending');assert.equal(history(accepted.id).length,4);
const recovered=await reconcile(args(accepted));assert.equal(recovered.state,'confirmed');assert.equal(recovered.event_revision,4);
await Promise.all([1,2,3].map(()=>reconcile({...args(accepted),project:true})));
assert.equal(history(accepted.id).length,4,'concurrent/remounted retries never duplicate history');
assert.equal((await reconcile({...args(accepted),project:true,transport:async request=>{
 if(request.mode==='receipt')throw Error('local readback unavailable');return transport(request);}})).state,'pending');
assert.equal((await reconcile({...args(accepted),project:true,transport:async request=>{
 const result=await transport(request);return request.mode==='receipt'?{...result,nonce:'x'.repeat(32)}:result;}})).state,'pending');
const responseFields=['shop','submission_id','operation_id','customer_gid','quote_revision','quote_hash','source_revision','source_sha256','decision','expected_revision'];
const signResponse=result=>createHmac('sha256',SECRET).update(JSON.stringify(['quote_decision_history_response_v1',
 ...responseFields.map(k=>result[k]),result.mode,result.nonce,result.verified_at_ms,result.state,result.event_revision])).digest('hex');
assert.equal((await reconcile({...args(accepted),project:true,transport:async request=>{
 const result=await transport(request);if(request.mode==='receipt'){result.event_revision=5;result.signature=signResponse(result);}return result;}})).state,'conflicting');
const originalRow=sheets.CustomOrderEvents.rows.find(row=>row[0]===accepted.operation);
const originalMetadata=originalRow[6];originalRow[6]=originalMetadata.replace('"accept"','"decline"');
assert.equal((await reconcile(args(accepted))).state,'conflicting');originalRow[6]=originalMetadata;
let before=transportCalls;
assert.equal((await reconcile({...args(accepted),readAuthorizedSource:async()=>{throw Error('no proof');}})).state,'unavailable');
assert.equal((await reconcile({...args(accepted),readAuthorizedSource:async()=>({...sources.get(accepted.id),revision:4,customer_gid:OTHER})})).state,'unavailable');
assert.equal(transportCalls,before,'no history access without canonical owner proof');
const source=sources.get(accepted.id),savedHash=source.sha256;source.sha256='e'.repeat(64);
assert.equal((await reconcile(args(accepted))).state,'conflicting');source.sha256=savedHash;
const changes=await fixture('changes','request_changes',2),decline=await fixture('decline','decline',3);
for(const f of [changes,decline]){
 assert.equal((await reconcile({...args(f),project:true})).state,'confirmed');
 const owned=await readOwnedWorkQuote({db,submissionId:f.id,identity:{shop:SHOP,customerGid:GID},nowMs:NOW,
  readOwnedSource:async()=>({...sources.get(f.id),revision:history(f.id).length})});
 assert.equal(owned.quote.hash,f.frozen.hash,'projection preserves the customer’s immutable decided snapshot');
 assert.equal(owned.decision.kind,f.decision);
 assert.equal((await readOwnedWorkQuote({db,submissionId:f.id,identity:{shop:SHOP,customerGid:GID},nowMs:NOW,
  readOwnedSource:async()=>({...sources.get(f.id),revision:2})})).state,'source_changed',
  'a decided quote cannot authorize an earlier canonical source revision');
 const events=history(f.id),last=events.at(-1);assert.equal(last.customer_status,'received');assert.equal(last.internal_status,'new');
 const publicThread=context.jillCustomOrderPublicThread_(f.id,events,'{}');
 assert.equal(publicThread.timeline.at(-1).author,'customer');assert.equal(publicThread.timeline.at(-1).kind,'customer_reply');
 assert.doesNotMatch(JSON.stringify(publicThread),/PRIVATE|internal_note|source_sha|customer_gid|quote_hash/);
}
// Existing global operation ID under a different request is a conflict, not
// permission to append another event. No other customer's data is returned.
const command={shop:SHOP,submission_id:changes.id,operation_id:accepted.operation,customer_gid:GID,
 quote_revision:1,quote_hash:changes.frozen.hash,source_revision:3,source_sha256:sources.get(changes.id).sha256,
 decision:'request_changes',expected_revision:4};
assert.equal((await exchange({command,mode:'project',secret:SECRET,transport,now,makeNonce})).state,'conflicting');
assert.equal((await exchange({command:{...command,customer_gid:OTHER},mode:'receipt',secret:SECRET,transport,now,makeNonce})).state,'unavailable');
// A verified old callback cannot become the new quote's HQ confirmation.
const delayed=await reconcile({...args(changes),transport:async request=>{
 const result=await transport(request);if(request.mode==='receipt'){
  const nextSource={...sources.get(changes.id),revision:4};
  const q2=freezeWorkQuote({submissionId:changes.id,revision:2,source:nextSource,calculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'});
  await publishWorkQuote({db,frozen:q2,operationId:op(50),expectedRevision:1,readAuthorizedSource:async()=>nextSource,now});
 }return result;}});
assert.equal(delayed.state,'stale');assert.equal(delayed.current_revision,2);
// A different canonical update between proof and append invalidates ordering.
const ordered=await fixture('ordering','decline',4);let insertRace=true;
const ordering=await reconcile({...args(ordered),project:true,transport:async request=>{
 if(insertRace){insertRace=false;const old=history(ordered.id).at(-1);
  context.jillCustomOrderAppendEvent_(sheets.CustomOrderEvents,{...old,event_id:'unrelated-update',revision:4,source:'merchant'});}
 return transport(request);}});
assert.equal(ordering.state,'stale');assert.equal(history(ordered.id).length,4);
assert.equal((await reconcile({...args(ordered),project:true})).event_revision,5);
for(const state of ['pending','confirmed','stale','conflicting','unavailable']){
 const model={...recovered,state};const view=inspectWorkQuotePreflight({decisionHistory:model});
 assert.equal(view.decision_history.state,state);assert.equal(view.can_create_order,false);assert.equal(view.decision_history.can_book_event,false);
}
// Exercise the actual verified Owner + signed canonical binding composition.
const session={shop:SHOP,isOnline:true,scope:'',expires:new Date(Date.now()+3600000),
 onlineAccessInfo:{associated_user:{id:123,account_owner:true},associated_user_scope:''}};
const binding={approvedEndpoint:'https://script.google.com/macros/s/AKfycbSyntheticHistoryProofUnpublished12345/exec',secret:SECRET,
 backendFetch:async(_url,{body})=>{const p=new URLSearchParams(body),id=p.get('submission_id');
  const proof={version:1,operation:'custom_order.merchant.owner_binding.result',ok:true,shop:SHOP,
   submission_id:id,source_revision:history(id).length,owner_status:'signed_shopify_customer',
   owner_customer_gid:GID,raw_payload_sha256:sources.get(id).sha256,verified_at_ms:clock,nonce:p.get('jill_hq_read_nonce')};
  proof.signature=createHmac('sha256',SECRET).update(['work_quote_owner_binding_v1',SHOP,id,String(proof.source_revision),GID,
   proof.raw_payload_sha256,String(clock),proof.nonce].join('\n')).digest('hex');return Response.json(proof);}};
const ownerArgs={...args(accepted),request:new Request('https://synthetic.invalid/quote'),
 authenticate:{admin:async()=>({session})},binding,sourceRevision:4};
assert.equal((await authorized(ownerArgs)).state,'confirmed');
ownerAvailable=false;before=transportCalls;await assert.rejects(()=>authorized(ownerArgs));assert.equal(transportCalls,before);ownerAvailable=true;
assert.equal((await authorized({enabled:false})).state,'not_enabled');
enabled=false;assert.equal((await reconcile({...args(accepted),project:true})).state,'pending');enabled=true;
assert.equal(sql.prepare('SELECT count(*) n FROM jill_work_commerce_intents').get().n,1);
assert.equal(sql.prepare('SELECT state FROM jill_work_commerce_intents').get().state,'accepted_pending_event');
assert.equal(sql.prepare('SELECT count(*) n FROM jill_work_commerce_links').get().n,0);
sql.close();
console.log('PASS signed quote-decision request history + HQ reconciliation: actual canonical GS append/read helpers, exact ACK and separate authenticated readback, lost ACK/readback failures, remount/concurrent deduplication, ownership/fingerprint/conflict/order denial, delayed-head protection, public-field allowlist and all HQ states; no commerce/mail/booking execution.');
