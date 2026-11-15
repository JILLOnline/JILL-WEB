import assert from 'node:assert/strict';
import {dispatchAuthorizedWorkDraftOrder,verifyWorkDraftDispatchClaim} from '../services/jill-order-desk/work-draft-order-dispatch.mjs';
import {JILL_MERCHANT_ACTIONS} from '../backend/jill-merchant-policy.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHmac} from 'node:crypto';
import {prepareWorkQuoteCalculation,projectWorkQuoteCalculation,WORK_QUOTE_SHOP_QUERY,WORK_QUOTE_CALCULATE} from '../services/jill-order-desk/work-quote-calculation.mjs';
import {freezeWorkQuote,publishWorkQuote,recordWorkQuoteDecision,advanceWorkCommerce,
 readAcceptedWorkQuoteForDraft} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {composeWorkDraftCreateCommand,readWorkDraftCreateAcknowledgment,WORK_DRAFT_ORDER_CREATE} from '../services/jill-order-desk/work-draft-order-create-command.mjs';
import {inspectAuthorizedAcceptedWorkDraftIntent as inspect,composeAuthorizedWorkDraftCreateCommand as composeAuthorized} from '../services/jill-order-desk/work-quote-source-boundary.mjs';
const SHOP='jill-work.myshopify.com',APP='f8e1ebdbae84490dc8ea5b133637e6c0',GID='gid://shopify/Customer/111';
const NOW=1794657600000,SECRET='synthetic-accepted-intent-key-not-a-credential';
let clock=NOW,nonce=0,authCalls=0,proofCalls=0,nativeCalls=0,historyCalls=0;
const now=()=>clock,makeNonce=()=>String(++nonce).padStart(32,'0'),op=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync('services/jill-order-desk/quote-proposals/0009_work_quote_agreements.sql','utf8'));
let afterStatement=()=>{};
const db={prepare(text){return {bind(...values){const execute=()=>{const result=sql.prepare(text).run(...values);afterStatement(text);return {meta:{changes:Number(result.changes)}};};return {
 first:async()=>text.includes('FROM jill_merchant_authority')?{shop:SHOP,environment:'WORK',app_client_id:APP,owner_staff_id:'123'}:
  text.includes('FROM jill_merchant_grants')?null:sql.prepare(text).get(...values)??null,
 run:async()=>execute(),execute,
};}};},async batch(statements){sql.exec('BEGIN');try{const rows=statements.map(s=>s.execute());sql.exec('COMMIT');return rows;}
 catch(error){sql.exec('ROLLBACK');throw error;}}};
const sources=new Map();
const nativeIntent={customer_gid:GID,lines:[{variant_id:'gid://shopify/ProductVariant/111',quantity:2,unit_price_cents:500,options:'Blue / Maya'}],
 fulfillment:'pickup',address:{address1:'1 Synthetic Way',city:'Test',zip:'32218',countryCode:'US'},
 shipping:{title:'Pickup',amount_cents:0},reward:null};
const prepared=prepareWorkQuoteCalculation(nativeIntent);
const bag=cents=>({shopMoney:{amount:(cents/100).toFixed(2),currencyCode:'USD'},presentmentMoney:{amount:(cents/100).toFixed(2),currencyCode:'USD'}});
function response(input,tax=0){return {data:{draftOrderCalculate:{userErrors:[],calculatedDraftOrder:{currencyCode:'USD',presentmentCurrencyCode:'USD',
 customer:{id:GID},taxesIncluded:false,acceptAutomaticDiscounts:false,discountCodes:[],warnings:[],
 lineItems:input.lineItems.map(line=>({variant:{id:line.variantId},quantity:line.quantity,custom:false,customAttributes:line.customAttributes,originalTotalSet:bag(1000)})),
 totalShippingPriceSet:bag(0),totalTaxSet:bag(tax),totalDiscountsSet:bag(0),totalPriceSet:bag(1000+tax),
 internal_cost:123,staff_notes:'PRIVATE'}}}};}
const originalCalculation=projectWorkQuoteCalculation({prepared,result:response(prepared.variables.input),nowMs:NOW}).calculation;
const scopes='write_draft_orders,read_draft_orders,read_customers,read_products';
const session={shop:SHOP,isOnline:true,scope:scopes,expires:new Date(Date.now()+3600000),
 onlineAccessInfo:{associated_user:{id:123,account_owner:true},associated_user_scope:scopes}};
let nativeMode='matching',afterNative=()=>{};
const admin={graphql:async(query,{variables})=>{
 assert([WORK_QUOTE_SHOP_QUERY,WORK_QUOTE_CALCULATE].includes(query),'no new provider operation');
 if(query===WORK_QUOTE_SHOP_QUERY)return Response.json({data:{shop:{myshopifyDomain:SHOP,currencyCode:'USD'},currentAppInstallation:{app:{apiKey:APP}}}});
 nativeCalls++;assert.deepEqual(variables.input,prepared.variables.input);assert.doesNotMatch(JSON.stringify(variables.input),/PRIVATE|internal_cost|staff|source_sha/);
 if(nativeMode==='unavailable')throw Error('local preflight unavailable');
 const result=response(variables.input,nativeMode==='changed_tax'?1:0);
 if(nativeMode==='wrong_customer')result.data.draftOrderCalculate.calculatedDraftOrder.customer.id='gid://shopify/Customer/222';
 if(nativeMode==='slow')clock+=31000;
 afterNative();return Response.json(result);
}};
const authenticate={admin:async()=>{authCalls++;return {session,admin};}};
const binding={approvedEndpoint:'https://script.google.com/macros/s/AKfycbSyntheticAcceptedIntentProof123456/exec',secret:SECRET,
 backendFetch:async(_url,{body})=>{proofCalls++;const p=new URLSearchParams(body),id=p.get('submission_id'),source=sources.get(id);
  const proof={version:1,operation:'custom_order.merchant.owner_binding.result',ok:true,shop:SHOP,submission_id:id,
   source_revision:source.revision,owner_status:'signed_shopify_customer',owner_customer_gid:source.customer_gid,
   raw_payload_sha256:source.sha256,verified_at_ms:clock,nonce:p.get('jill_hq_read_nonce')};
  proof.signature=createHmac('sha256',SECRET).update(['work_quote_owner_binding_v1',SHOP,id,String(proof.source_revision),
   proof.owner_customer_gid,proof.raw_payload_sha256,String(clock),proof.nonce].join('\n')).digest('hex');return Response.json(proof);}};
const fields=['shop','submission_id','operation_id','customer_gid','quote_revision','quote_hash','source_revision','source_sha256','decision','expected_revision'];
let historyMode='present';
const transport=async request=>{historyCalls++;const state=historyMode;
 const result=Object.fromEntries(fields.map(k=>[k,request[k]]));Object.assign(result,{mode:request.mode,nonce:request.nonce,
  verified_at_ms:clock,state,event_revision:state==='present'?4:0});
 result.signature=createHmac('sha256',SECRET).update(JSON.stringify(['quote_decision_history_response_v1',...fields.map(k=>result[k]),
  result.mode,result.nonce,result.verified_at_ms,result.state,result.event_revision])).digest('hex');return result;};
async function fixture(name,index,decision='accept'){
 const id='jill:accepted-intent-'+name,source={customer_gid:GID,revision:3,sha256:'a'.repeat(64)};sources.set(id,source);
 const frozen=freezeWorkQuote({submissionId:id,revision:1,source,calculation:originalCalculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'});
 await publishWorkQuote({db,frozen,operationId:op(index),expectedRevision:0,readAuthorizedSource:async()=>source,now});
 await recordWorkQuoteDecision({db,submissionId:id,operationId:op(index+100),revision:1,hash:frozen.hash,decision,
  identity:{shop:SHOP,customerGid:GID},readOwnedSource:async()=>source,nowMs:NOW});
 source.revision=4;return {id,frozen,operationId:op(index+100)};
}
const args=f=>({enabled:true,request:new Request('https://synthetic.invalid/quote'),authenticate,db,submissionId:f.id,
 quoteRevision:1,operationId:f.operationId,sourceRevision:4,binding,transport,secret:SECRET,now,makeNonce});
assert.equal((await inspect({enabled:false})).state,'not_enabled');assert.equal((await composeAuthorized({enabled:false})).state,'not_enabled');assert.equal(authCalls+proofCalls+nativeCalls+historyCalls,0);
const f=await fixture('main',1);
const ready=await inspect(args(f));assert.equal(ready.state,'not_attempted');assert.equal(ready.can_create_order,false);
assert(ready.acceptance.confirmed);assert(Object.isFrozen(ready.intent));
assert.equal(ready.intent.operation_id,f.operationId);assert.equal(ready.intent.quote_hash,f.frozen.hash);
assert.deepEqual(JSON.parse(ready.intent.shopify_input_json),prepared.variables.input);
assert.doesNotMatch(ready.intent.shopify_input_json,/PRIVATE|internal_cost|staff|source_sha|quote_hash|reservation_id/);
assert.deepEqual((await inspect(args(f))).intent,ready.intent,'fresh preflight never changes immutable intent identity');
// Source-only create composition uses the existing verified intent/fixtures.
const accepted=await readAcceptedWorkQuoteForDraft({db,submissionId:f.id,revision:1,operationId:f.operationId,
 readAuthorizedSource:async()=>sources.get(f.id),nowMs:NOW});
const composition=composeWorkDraftCreateCommand({accepted,bound:ready,nowMs:NOW});
assert.equal(composition.state,'composed');assert.equal(composition.dispatch_enabled,false);
const command=composition.command,variables=JSON.parse(command.variables_json);
assert(Object.isFrozen(command));assert.equal(command.query,WORK_DRAFT_ORDER_CREATE);assert.equal(command.dispatch_enabled,false);
assert.equal(command.operation_id,f.operationId);assert.equal(command.quote_hash,f.frozen.hash);
assert.deepEqual(Object.keys(variables),['input']);
assert.deepEqual(Object.keys(variables.input).sort(),[...Object.keys(prepared.variables.input),'customAttributes','tags'].sort());
const {customAttributes,tags,...nativeInput}=variables.input;
assert.deepEqual(nativeInput,prepared.variables.input,'exact native customer/variant/quantity/personalization/delivery/price/currency/discount input survives');
assert.deepEqual(tags,['jill-op-'+f.operationId]);
assert.equal(customAttributes.find(a=>a.key==='jill_quote_hash').value,f.frozen.hash);
assert.doesNotMatch(command.variables_json,/PRIVATE|internal_cost|staff|margin|credential|source_sha256|reservation_id/);
assert.equal(composeWorkDraftCreateCommand({accepted,bound:ready,nowMs:NOW}).command.create_input_sha256,command.create_input_sha256);
assert.equal((await composeAuthorized(args(f))).command.create_input_sha256,command.create_input_sha256);
// Closed canonical policy cannot be overridden by injected transports/options.
assert.equal(JILL_MERCHANT_ACTIONS['draft.create'].enabled,false);
assert.equal((await dispatchAuthorizedWorkDraftOrder({enabled:false})).state,'not_enabled');
const traffic=nativeCalls+proofCalls+historyCalls;
const blocked=await Promise.all([1,2,3].map(()=>dispatchAuthorizedWorkDraftOrder({...args(f),
 permission:{allowed:true},policy:{enabled:true},dispatch_enabled:true})));
assert(blocked.every(x=>x.state==='policy_off'&&x.dispatch_enabled===false));
assert.equal(nativeCalls+proofCalls+historyCalls,traffic,'OFF policy does not touch private proof, calculation, claim or SDK mutation');
assert.equal(sql.prepare('SELECT state FROM jill_work_commerce_intents WHERE submission_id=?').get(f.id).state,'accepted_pending_event');
assert.equal((await dispatchAuthorizedWorkDraftOrder({...args(f),authenticate:{admin:async()=>{throw Error('unauthenticated');}}})).state,'permission_denied');
assert.equal((await dispatchAuthorizedWorkDraftOrder({...args(f),authenticate:{admin:async()=>({session:{...session,isOnline:false},admin})}})).state,'permission_denied');
const freshClaim={...accepted,commerceState:'creating_draft',draftGid:null};
assert.equal(verifyWorkDraftDispatchClaim({accepted:freshClaim,bound:ready,command,nowMs:NOW}),true);
for(const mutate of [a=>a.commerceState='needs_reconciliation',a=>a.commerceState='draft_linked',
 a=>a.draftGid='gid://shopify/DraftOrder/111',a=>a.operationId=op(999),a=>a.hash='f'.repeat(64)]){
 const changed=structuredClone(freshClaim);mutate(changed);
 assert.throws(()=>verifyWorkDraftDispatchClaim({accepted:changed,bound:ready,command,nowMs:NOW}),/work_draft_dispatch_conflict/);
}
assert.throws(()=>verifyWorkDraftDispatchClaim({accepted:freshClaim,bound:ready,command:{...command,shop:'foreign.myshopify.com'},nowMs:NOW}),/work_draft_dispatch_conflict/);
assert.throws(()=>verifyWorkDraftDispatchClaim({accepted:freshClaim,bound:ready,command,nowMs:NOW+31000}),/work_draft_dispatch_conflict/);

await assert.rejects(()=>composeAuthorized({...args(f),authenticate:{admin:async()=>({session:{...session,isOnline:false},admin})}}));
for(const mutate of [b=>b.state='pending',b=>b.acceptance.confirmed=false,b=>b.acceptance.operation_id=op(999),
 b=>b.intent.quote_revision=2,b=>b.intent.customer_gid='gid://shopify/Customer/222',
 b=>b.valid_until_ms=NOW,b=>b.valid_until_ms=NOW+30001,
 b=>b.intent.shopify_input_json=JSON.stringify({...JSON.parse(b.intent.shopify_input_json),note:'PRIVATE'}),
 b=>b.intent.private_note='PRIVATE',b=>b.acceptance.credentials='PRIVATE']){
 const changed=structuredClone(ready);mutate(changed);
 const denied=composeWorkDraftCreateCommand({accepted,bound:changed,nowMs:NOW});assert.equal(denied.state,'conflicting');assert.equal(denied.command,null);
}
assert.equal(composeWorkDraftCreateCommand({accepted:{...accepted,commerceState:'creating_draft'},bound:ready,nowMs:NOW}).state,'conflicting');
assert.equal(composeWorkDraftCreateCommand({accepted,bound:ready,nowMs:NOW+31000}).state,'conflicting');
assert.equal(sql.prepare('SELECT state FROM jill_work_commerce_intents WHERE submission_id=?').get(f.id).state,'accepted_pending_event',
 'composition never consumes a claim or changes durable lifecycle');
const acknowledgment=(cmd,id='gid://shopify/DraftOrder/111')=>{const input=JSON.parse(cmd.variables_json).input;return {data:{draftOrderCreate:{userErrors:[],
 draftOrder:{id,customer:{id:input.purchasingEntity.customerId},customAttributes:input.customAttributes,tags:input.tags,internal_cost:'PRIVATE'}}}};};
const ack=readWorkDraftCreateAcknowledgment({command,result:acknowledgment(command)});
assert.equal(ack.id,'gid://shopify/DraftOrder/111');assert.equal(ack.confirmed,false);assert.equal(ack.requires_readback,true);
assert.doesNotMatch(JSON.stringify(ack),/PRIVATE|internal_cost/);
for(const mutate of [r=>r.errors=[{message:'PRIVATE'}],r=>r.data.draftOrderCreate.userErrors=[{field:['input'],message:'PRIVATE'}],
 r=>r.data.draftOrderCreate.draftOrder=null,r=>r.data.draftOrderCreate.draftOrder.id='gid://shopify/Order/111',
 r=>r.data.draftOrderCreate.draftOrder.customer.id='gid://shopify/Customer/222',
 r=>r.data.draftOrderCreate.draftOrder.tags=[],r=>r.data.draftOrderCreate.draftOrder.customAttributes[0].value='wrong-request']){
 const result=structuredClone(acknowledgment(command));mutate(result);
 assert.throws(()=>readWorkDraftCreateAcknowledgment({command,result}),/^Error: work_draft_create_unconfirmed$/);
}
assert.throws(()=>readWorkDraftCreateAcknowledgment({command,result:undefined}),/work_draft_create_unconfirmed/);
assert.throws(()=>readWorkDraftCreateAcknowledgment({command,result:{...acknowledgment(command),diagnostics:'x'.repeat(65537)}}),/work_draft_create_unconfirmed/);

let before=nativeCalls;historyMode='missing';assert.equal((await inspect(args(f))).state,'pending');assert.equal(nativeCalls,before);historyMode='present';
for(const mode of ['unavailable','wrong_customer','slow']){nativeMode=mode;assert.equal((await inspect(args(f))).state,'unavailable');clock=NOW;}
nativeMode='changed_tax';assert.equal((await inspect(args(f))).state,'conflicting');nativeMode='matching';
const source=sources.get(f.id);source.customer_gid='gid://shopify/Customer/222';assert.equal((await inspect(args(f))).state,'unavailable');source.customer_gid=GID;
source.sha256='c'.repeat(64);assert.equal((await inspect(args(f))).state,'conflicting');source.sha256='a'.repeat(64);
assert.equal((await inspect({...args(f),operationId:op(999)})).state,'conflicting');
assert.equal((await inspect({...args(f),sourceRevision:3})).state,'unavailable');
sources.set('jill:accepted-intent-unpublished',{customer_gid:GID,revision:4,sha256:'a'.repeat(64)});
assert.equal((await inspect({...args(f),submissionId:'jill:accepted-intent-unpublished'})).state,'unavailable');
clock=NOW+3600001;assert.equal((await inspect(args(f))).state,'conflicting');clock=NOW;
const declined=await fixture('declined',2,'decline');
// A correctly signed peer reporting a non-accept decision cannot bind commerce.
assert.equal((await inspect(args(declined))).state,'conflicting');
sql.prepare('UPDATE jill_work_quote_heads SET revision=2 WHERE submission_id=?').run(f.id);
assert.equal((await inspect(args(f))).state,'conflicting');sql.prepare('UPDATE jill_work_quote_heads SET revision=1 WHERE submission_id=?').run(f.id);
afterNative=()=>{source.sha256='d'.repeat(64);};assert.equal((await inspect(args(f))).state,'unavailable');source.sha256='a'.repeat(64);afterNative=()=>{};
// Bound mode cannot advance the outbox or spend the claim without the exact
// signed acceptance + immutable fresh native input supplied by its server seam.
let creates=0,found=false;
const actual=(fixture,gid='gid://shopify/DraftOrder/111')=>({id:gid,customer_gid:GID,quote_hash:fixture.frozen.hash,
 submission_id:fixture.id,operation_id:fixture.operationId,input_sha256:fixture.frozen.terms.calculation_input_sha256,
 address_sha256:fixture.frozen.terms.address_sha256,currency:'USD',totals:fixture.frozen.terms.totals,
 address:fixture.frozen.terms.address,shipping_title:fixture.frozen.terms.shipping_title,fulfillment:fixture.frozen.terms.fulfillment,
 lines:fixture.frozen.terms.lines,reward:fixture.frozen.terms.reward});
const engine={db,submissionId:f.id,nowMs:NOW,now,authorizeStaff:async()=>true,
 readDraftIntent:async()=>ready,createDraft:async payload=>{const {draftIntent}=payload;assert(!Object.hasOwn(payload,'terms'));creates++;assert.deepEqual(draftIntent,ready.intent);throw Error('lost response AFTER simulated create');},
 findDrafts:async()=>found?[{id:'gid://shopify/DraftOrder/111'}]:[],readDraft:async()=>actual(f)};
assert.equal((await advanceWorkCommerce({...engine,readDraftIntent:undefined,confirmPublicAcceptance:async()=>({confirmed:true})})).reason,'draft_intent_unverified',
 'a bare confirmation callback cannot bypass the bound intent requirement');
assert.equal((await advanceWorkCommerce({...engine,readDraftIntent:async()=>({...ready,intent:{...ready.intent,operation_id:op(999)}})})).reason,'draft_intent_unverified');
assert.equal(sql.prepare('SELECT state FROM jill_work_commerce_intents WHERE submission_id=?').get(f.id).state,'accepted_pending_event');
const concurrent=await Promise.all([advanceWorkCommerce(engine),advanceWorkCommerce(engine)]);
assert.equal(creates,1);assert(concurrent.some(x=>x.state==='needs_reconciliation'));
before=nativeCalls;const pending=await inspect(args(f));assert.equal(pending.state,'pending');assert.deepEqual(pending.intent,ready.intent);assert.equal(nativeCalls,before);
for(let n=0;n<2;n++)assert.equal((await advanceWorkCommerce({...engine,readDraftIntent:async()=>{throw Error('must not reprepare a spent claim');}})).state,'needs_reconciliation');
assert.equal(creates,1,'empty search never authorizes another create');
assert.equal((await advanceWorkCommerce({...engine,findDrafts:async()=>{throw Error('lookup unavailable');}})).state,'needs_reconciliation');
found=true;clock=NOW+3600001;
assert.equal((await inspect(args(f))).state,'pending','expiry never recreates a spent intent');
const recovered=await Promise.all([advanceWorkCommerce(engine),advanceWorkCommerce(engine)]);
assert(recovered.every(x=>x.state==='draft_linked'),'concurrent authenticated same-ID readbacks link idempotently');
const confirmed=await inspect(args(f));assert.equal(confirmed.state,'confirmed');assert.deepEqual(confirmed.intent,ready.intent);assert.equal(creates,1);
assert.equal(sql.prepare('SELECT count(*) n FROM jill_work_commerce_links WHERE submission_id=?').get(f.id).n,1);clock=NOW;
// Advance the next established dependency: a create ACK is only an observed
// ID. A failed authenticated readback keeps the same spent operation pending.
const ackFixture=await fixture('ack-handoff',6),ackReady=await inspect(args(ackFixture));
const ackAccepted=await readAcceptedWorkQuoteForDraft({db,submissionId:ackFixture.id,revision:1,operationId:ackFixture.operationId,
 readAuthorizedSource:async()=>sources.get(ackFixture.id),nowMs:NOW});
const ackCommand=composeWorkDraftCreateCommand({accepted:ackAccepted,bound:ackReady,nowMs:NOW}).command;
let ackCreates=0,readbackAvailable=false;
const ackEngine={...engine,submissionId:ackFixture.id,readDraftIntent:async()=>ackReady,
 createDraft:async()=>{ackCreates++;return readWorkDraftCreateAcknowledgment({command:ackCommand,result:acknowledgment(ackCommand,'gid://shopify/DraftOrder/666')});},
 readDraft:async()=>{if(!readbackAvailable)throw Error('local unavailable readback');return actual(ackFixture,'gid://shopify/DraftOrder/666');}};
assert.equal((await advanceWorkCommerce(ackEngine)).state,'needs_reconciliation');
assert.equal(sql.prepare('SELECT count(*) n FROM jill_work_commerce_links WHERE submission_id=?').get(ackFixture.id).n,0);
assert.equal((await composeAuthorized(args(ackFixture))).state,'pending','spent operation cannot compose a fresh create command');
readbackAvailable=true;assert.equal((await advanceWorkCommerce(ackEngine)).state,'draft_linked');assert.equal(ackCreates,1);
// A matching metadata marker with the wrong actual customer is quarantined.
const wrong=await fixture('wrong-readback',3),wrongPrepared=await inspect(args(wrong));let wrongCreates=0;
const wrongEngine={...engine,submissionId:wrong.id,readDraftIntent:async()=>wrongPrepared,
 createDraft:async()=>{wrongCreates++;return {id:'gid://shopify/DraftOrder/222'};},
 readDraft:async()=>({...actual(wrong,'gid://shopify/DraftOrder/222'),customer_gid:'gid://shopify/Customer/222'})};
assert.equal((await advanceWorkCommerce(wrongEngine)).state,'quarantined');assert.equal((await inspect(args(wrong))).state,'conflicting');
assert.equal((await advanceWorkCommerce(wrongEngine)).state,'quarantined');assert.equal(wrongCreates,1);
// Conflicting private dispatch proof is quarantined in the existing owner.
const conflictFixture=await fixture('dispatch-conflict',7),conflictReady=await inspect(args(conflictFixture));
assert.equal((await advanceWorkCommerce({...engine,submissionId:conflictFixture.id,readDraftIntent:async()=>conflictReady,
 createDraft:async()=>{throw Error('work_draft_dispatch_conflict');}})).state,'quarantined');
assert.equal((await dispatchAuthorizedWorkDraftOrder(args(f))).state,'policy_off','restart with an already linked/spent operation cannot dispatch');
// Freshness can expire while the atomic claim is outstanding. Consume safely
// into reconciliation without executing the simulated external create.
const aged=await fixture('claim-expiry',4),agedPrepared=await inspect(args(aged));let agedCreates=0;
afterStatement=text=>{if(text.includes("SET state='creating_draft'"))clock=NOW+31001;};
assert.equal((await advanceWorkCommerce({...engine,submissionId:aged.id,readDraftIntent:async()=>agedPrepared,
 createDraft:async()=>{agedCreates++;return {id:'gid://shopify/DraftOrder/333'};}})).state,'needs_reconciliation');
assert.equal(agedCreates,0);afterStatement=()=>{};clock=NOW;
// A late create response cannot replace an already observed different ID.
const race=await fixture('late-id',5),racePrepared=await inspect(args(race));let release,started;
const start=new Promise(resolve=>{started=resolve;});
const raceEngine={...engine,submissionId:race.id,readDraftIntent:async()=>racePrepared,
 createDraft:async()=>{started();return new Promise(resolve=>{release=resolve;});},
 findDrafts:async()=>[{id:'gid://shopify/DraftOrder/444'}],readDraft:async()=>actual(race,'gid://shopify/DraftOrder/444')};
const late=advanceWorkCommerce(raceEngine);await start;
assert.equal((await advanceWorkCommerce(raceEngine)).draft_gid,'gid://shopify/DraftOrder/444');
release({id:'gid://shopify/DraftOrder/555'});assert.equal((await late).state,'quarantined');
assert.equal(sql.prepare('SELECT draft_gid FROM jill_work_commerce_intents WHERE submission_id=?').get(race.id).draft_gid,'gid://shopify/DraftOrder/444');
await assert.rejects(()=>readAcceptedWorkQuoteForDraft({db,submissionId:race.id,revision:1,operationId:race.operationId,
 readAuthorizedSource:async()=>sources.get(race.id),nowMs:NOW}),/draft_conflict/);
assert(sql.prepare('SELECT count(*) n FROM jill_work_commerce_links WHERE order_gid IS NOT NULL').get().n===0);
sql.close();
console.log('PASS controlled dispatch eligibility: canonical draft.create OFF cannot be overridden, zero SDK/claim activity, exact fresh claim integrity, spent/expired/mismatched rejection and conflict quarantine; mutation arm remains unactivated.');
console.log('PASS source-only create-command composition: exact allowlisted native input/correlation, immutable operation/payload, stale/unauthorized/unsupported denial, dispatch OFF; ACK observed ID requires readback, failures retain one spent claim.');
console.log('PASS accepted agreement → immutable native draft intent: signed acceptance, canonical owner/hash/current revision, fresh exact Shopify preflight, privacy allowlist, stable retry identity; existing single-create claim, lost-response/empty-search holds, concurrent link/readback, expired-claim and late-ID quarantine; only local simulated creates, no provider/invoice/payment/booking execution.');
