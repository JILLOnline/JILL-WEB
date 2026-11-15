import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {readAuthorizedWorkDraftOrder as read,WORK_DRAFT_ORDER_READ,WORK_DRAFT_ORDER_FIND,
 workDraftReconciliationReaders} from '../services/jill-order-desk/work-draft-order-read.mjs';
import {prepareWorkQuoteCalculation,projectWorkQuoteCalculation,WORK_QUOTE_SHOP_QUERY} from '../services/jill-order-desk/work-quote-calculation.mjs';
import {workDraftOrderCorrelation} from '../services/jill-order-desk/work-quote-commerce-handoff.mjs';
import {freezeWorkQuote,publishWorkQuote,recordWorkQuoteDecision,advanceWorkCommerce} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {readAuthorizedAcceptedWorkDraftOrder as ownedRead} from '../services/jill-order-desk/work-quote-source-boundary.mjs';
const SHOP='jill-work.myshopify.com',APP='f8e1ebdbae84490dc8ea5b133637e6c0',GID='gid://shopify/Customer/111';
const ID='jill:readback-synthetic-111',DRAFT='gid://shopify/DraftOrder/111',NOW=1794657600000;
const OP='00000000-0000-0000-0000-000000000111',SECRET='synthetic-draft-read-proof-not-a-credential';
const source={customer_gid:GID,revision:3,sha256:'a'.repeat(64)};
const intent={customer_gid:GID,lines:[{variant_id:'gid://shopify/ProductVariant/111',quantity:2,unit_price_cents:500,options:'Blue / Maya'}],
 fulfillment:'shipping',address:{address1:'1 Synthetic Way',city:'Test',provinceCode:'FL',zip:'32218',countryCode:'US'},
 shipping:{title:'Approved shipping',amount_cents:100},reward:{reservation_id:'synthetic-reservation-111',code:'ORIGINAL_V13_CODE',discount_cents:50,policy:'v13'}};
const prepared=prepareWorkQuoteCalculation(intent),bag=cents=>({shopMoney:{amount:(cents/100).toFixed(2),currencyCode:'USD'},presentmentMoney:{amount:(cents/100).toFixed(2),currencyCode:'USD'}});
const calculated={currencyCode:'USD',presentmentCurrencyCode:'USD',customer:{id:GID},taxesIncluded:false,acceptAutomaticDiscounts:false,
 discountCodes:['ORIGINAL_V13_CODE'],warnings:[],lineItems:[{variant:{id:intent.lines[0].variant_id},quantity:2,custom:false,
 customAttributes:prepared.variables.input.lineItems[0].customAttributes,originalTotalSet:bag(1000)}],
 totalShippingPriceSet:bag(100),totalTaxSet:bag(20),totalDiscountsSet:bag(50),totalPriceSet:bag(1070)};
const calculation=projectWorkQuoteCalculation({prepared,result:{data:{draftOrderCalculate:{userErrors:[],calculatedDraftOrder:calculated}}},nowMs:NOW}).calculation;
const frozen=freezeWorkQuote({submissionId:ID,revision:1,source,calculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'});
const accepted={terms:frozen.terms,hash:frozen.hash,staffId:'123',operationId:OP,commerceState:'needs_reconciliation',draftGid:DRAFT};
const correlation=workDraftOrderCorrelation({accepted});
const rawDraft={...structuredClone(calculated),id:DRAFT,ready:true,allowDiscountCodesInCheckout:false,allVariantPricesOverridden:true,
 appliedDiscount:null,customAttributes:[...correlation.customAttributes,{key:'internal_cost',value:'PRIVATE staff diagnostic'}],
 tags:[correlation.tag,'unrelated-tag'],shippingAddress:prepared.intent.address,shippingLine:{title:intent.shipping.title},
 lineItems:{nodes:calculated.lineItems.map(l=>({...l,components:[],appliedDiscount:null,priceOverride:{amount:'5.00',currencyCode:'USD'}})),pageInfo:{hasNextPage:false}},
 note2:'PRIVATE staff note',internal_cost:9876,diagnostics:'PRIVATE'};
assert.doesNotMatch(WORK_DRAFT_ORDER_READ+WORK_DRAFT_ORDER_FIND,/\bmutation\b|invoiceUrl|note2|billingAddress|\bemail\b|\bphone\b/);
let calls=[],expectedCalls=0,mode='matching',identityMutation=x=>x,draftMutation=x=>x,afterLookup=()=>{},cancelled=false,authority=true;
const identity=()=>({shop:{myshopifyDomain:SHOP,currencyCode:'USD'},currentAppInstallation:{app:{apiKey:APP}}});
const scopes='read_draft_orders,read_customers,read_products';
const session={shop:SHOP,isOnline:true,scope:scopes,expires:new Date(Date.now()+3600000),
 onlineAccessInfo:{associated_user:{id:123,account_owner:true},associated_user_scope:scopes}};
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync('services/jill-order-desk/quote-proposals/0009_work_quote_agreements.sql','utf8'));
const db={prepare(text){return {bind(...values){const execute=()=>{const row=sql.prepare(text).run(...values);return {meta:{changes:Number(row.changes)}};};return {
 first:async()=>text.includes('FROM jill_merchant_authority')?(authority?{shop:SHOP,environment:'WORK',app_client_id:APP,owner_staff_id:'123'}:null):
  text.includes('FROM jill_merchant_grants')?null:sql.prepare(text).get(...values)??null,
 run:async()=>execute(),execute,
};}};},async batch(statements){sql.exec('BEGIN');try{const rows=statements.map(x=>x.execute());sql.exec('COMMIT');return rows;}
 catch(error){sql.exec('ROLLBACK');throw error;}}};
const admin={graphql:async(query,options)=>{
 assert([WORK_QUOTE_SHOP_QUERY,WORK_DRAFT_ORDER_READ,WORK_DRAFT_ORDER_FIND].includes(query));
 assert.equal(options.tries,1);assert(options.signal);calls.push({query,variables:options.variables});
 if(query===WORK_QUOTE_SHOP_QUERY)return Response.json({data:identityMutation(identity())});
 if(mode==='timeout')return new Promise(()=>{});
 if(mode==='body_timeout')return new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"data":'));},cancel(){cancelled=true;}}));
 if(mode==='403')return new Response('PRIVATE',{status:403});
 if(mode==='503'||mode==='404')return new Response('PRIVATE',{status:Number(mode)});
 if(mode==='access_error')return Response.json({errors:[{message:'PRIVATE',extensions:{code:'ACCESS_DENIED'}}],data:{draftOrder:null}});
 if(mode==='graphql_error')return Response.json({errors:[{message:'PRIVATE'}],data:{...identity(),draftOrder:null}});
 if(mode==='oversize')return new Response('x'.repeat(65537));
 if(mode==='large_header')return new Response('{}',{headers:{'content-length':'65537'}});
 if(mode==='bad_utf8')return new Response(new Uint8Array([255]));
 if(mode==='missing_field')return Response.json({data:identity()});
 const draft=draftMutation(structuredClone(rawDraft));
 const data=identity();
 if(query===WORK_DRAFT_ORDER_READ)data.draftOrder=mode==='not_found'?null:draft;
 else{assert.equal(options.variables.query,'tag:"'+correlation.tag+'"');data.draftOrders={nodes:mode==='not_found'?[]:
  mode==='multiple'?[draft,{...draft,id:'gid://shopify/DraftOrder/222'}]:[draft],pageInfo:{hasNextPage:mode==='pagination'}};}
 afterLookup();return Response.json({data});
}};
const authenticate={admin:async()=>({session,admin})};let expected=structuredClone(accepted);
const args={enabled:true,request:new Request('https://synthetic.invalid/?draft_gid=gid://shopify/DraftOrder/999'),
 authenticate,db,now:()=>NOW,readExpected:async()=>{expectedCalls++;return structuredClone(expected);}};
assert.equal((await read({...args,enabled:false})).state,'not_enabled');assert.equal(calls.length+expectedCalls,0);
const verified=await read(args);assert.equal(verified.state,'verified_match');assert.equal(verified.can_create_order,false);
assert.equal(calls.at(-1).variables.id,DRAFT,'request URL cannot choose a Draft Order');
assert.equal(verified.draft.operation_id,OP);assert.deepEqual(verified.draft.totals,frozen.terms.totals);
assert.deepEqual(verified.draft.reward,intent.reward,'existing v13 receipt context is preserved after exact native code/value verification');
assert.doesNotMatch(JSON.stringify(verified),/PRIVATE|internal_cost|staff note|diagnostics|source_sha256|note2/);
assert(!scopes.includes('write_'),'read-only permissions must be sufficient');
for(const change of [s=>s.shop='foreign.myshopify.com',s=>s.isOnline=false,s=>s.expires=new Date(0),
 s=>s.onlineAccessInfo.associated_user.account_owner=false,
 ...scopes.split(',').map(scope=>s=>s.onlineAccessInfo.associated_user_scope=scopes.split(',').filter(x=>x!==scope).join(','))]){
 const invalid=structuredClone(session);change(invalid);const before=calls.length;
 assert.equal((await read({...args,authenticate:{admin:async()=>({session:invalid,admin})}})).state,'permission_denied');assert.equal(calls.length,before);
}
identityMutation=x=>({...x,shop:{...x.shop,myshopifyDomain:'foreign.myshopify.com'}});let before=expectedCalls;
assert.equal((await read(args)).state,'wrong_shop');assert.equal(expectedCalls,before);identityMutation=x=>x;
identityMutation=x=>({...x,currentAppInstallation:{app:{apiKey:'foreign-app'}}});assert.equal((await read(args)).state,'permission_denied');identityMutation=x=>x;
authority=false;assert.equal((await read(args)).state,'upstream_unavailable');authority=true;
assert.equal((await read({...args,readExpected:async()=>{throw Error('PRIVATE canonical source outage');}})).state,'upstream_unavailable');
mode='not_found';assert.equal((await read(args)).state,'not_found');
for(const state of ['missing_field','503','404','graphql_error','oversize','large_header','bad_utf8']){
 mode=state;const result=await read(args);assert.equal(result.state,'upstream_unavailable',state);assert.equal(result.draft,null);assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
}
for(const state of ['403','access_error']){mode=state;assert.equal((await read(args)).state,'permission_denied');}
for(const state of ['timeout','body_timeout']){mode=state;assert.equal((await read({...args,deadlineMs:5})).state,'upstream_unavailable');}
assert(cancelled,'body deadline must cancel an unresponsive stream');mode='matching';
for(const mutate of [d=>d.id='gid://shopify/DraftOrder/222',d=>d.customer.id='gid://shopify/Customer/222',
 d=>d.customAttributes[0].value='different-request',d=>d.customAttributes.push(d.customAttributes[0]),
 d=>d.tags=[],d=>d.lineItems.nodes[0].variant.id='gid://shopify/ProductVariant/222',
 d=>d.lineItems.nodes[0].priceOverride.amount='5.01',d=>d.lineItems.nodes[0].components=[{id:'component'}],
 d=>d.lineItems.nodes[0].appliedDiscount={value:1},d=>d.lineItems.pageInfo.hasNextPage=true,
 d=>d.shippingAddress.city='Different city',d=>d.shippingLine.title='Different service',
 d=>d.totalTaxSet=bag(21),d=>d.discountCodes=['OTHER_CODE'],d=>d.appliedDiscount={value:50},
 d=>d.allowDiscountCodesInCheckout=true,d=>d.allVariantPricesOverridden=false]){
 draftMutation=d=>{mutate(d);return d;};assert.equal((await read(args)).state,'mismatch');
}draftMutation=x=>x;
draftMutation=d=>({...d,ready:false});assert.equal((await read(args)).state,'upstream_unavailable');draftMutation=x=>x;
expected.draftGid='https://untrusted.invalid/draft/111';before=calls.length;
assert.equal((await read(args)).state,'mismatch');assert.equal(calls.length,before+1,'invalid server reference never reaches resource query');
expected.draftGid=null;assert.equal((await read(args)).state,'verified_match');assert.equal(calls.at(-1).query,WORK_DRAFT_ORDER_FIND);
for(const state of ['not_found','multiple','pagination']){mode=state;assert.equal((await read(args)).state,state==='not_found'?'not_found':'mismatch');}mode='matching';
expected=structuredClone(accepted);const expiry=session.expires;
afterLookup=()=>{session.expires=new Date(0);};assert.equal((await read(args)).state,'permission_denied');session.expires=expiry;afterLookup=()=>{};
afterLookup=()=>{expected.terms.revision=2;expected.hash=freezeWorkQuote({submissionId:ID,revision:2,source,calculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'}).hash;};
assert.equal((await read(args)).state,'mismatch');expected=structuredClone(accepted);afterLookup=()=>{};
// Full integration: canonical owned source → existing SDK adapter → existing
// spent-claim reconciliation. No create callback may be invoked by these reads.
await publishWorkQuote({db,frozen,operationId:'00000000-0000-0000-0000-000000000001',expectedRevision:0,readAuthorizedSource:async()=>source,now:()=>NOW});
await recordWorkQuoteDecision({db,submissionId:ID,operationId:OP,revision:1,hash:frozen.hash,decision:'accept',
 identity:{shop:SHOP,customerGid:GID},readOwnedSource:async()=>source,nowMs:NOW});
sql.prepare("UPDATE jill_work_commerce_intents SET state='needs_reconciliation' WHERE submission_id=?").run(ID);source.revision=4;
let nonce=0;
const binding={approvedEndpoint:'https://script.google.com/macros/s/AKfycbSyntheticDraftReadOwnerProof12345/exec',secret:SECRET,
 backendFetch:async(_url,{body})=>{const p=new URLSearchParams(body),proof={version:1,operation:'custom_order.merchant.owner_binding.result',ok:true,
 shop:SHOP,submission_id:ID,source_revision:4,owner_status:'signed_shopify_customer',owner_customer_gid:GID,
 raw_payload_sha256:source.sha256,verified_at_ms:NOW,nonce:p.get('jill_hq_read_nonce')};
 proof.signature=createHmac('sha256',SECRET).update(['work_quote_owner_binding_v1',SHOP,ID,'4',GID,source.sha256,String(NOW),proof.nonce].join('\n')).digest('hex');return Response.json(proof);}};
const ownedArgs={enabled:true,request:args.request,authenticate,db,submissionId:ID,quoteRevision:1,operationId:OP,sourceRevision:4,binding,now:()=>NOW,
 makeNonce:()=>String(++nonce).padStart(32,'0')};
const readers=workDraftReconciliationReaders({readback:()=>ownedRead(ownedArgs)});let creates=0;
const engine={db,submissionId:ID,nowMs:NOW,authorizeStaff:async()=>true,
 createDraft:async()=>{creates++;throw Error('forbidden create');},...readers};
mode='not_found';for(let n=0;n<2;n++)assert.equal((await advanceWorkCommerce(engine)).state,'needs_reconciliation');
mode='503';assert.equal((await advanceWorkCommerce(engine)).state,'needs_reconciliation');assert.equal(creates,0);
mode='matching';assert.equal((await advanceWorkCommerce(engine)).state,'draft_linked');assert.equal(creates,0);
assert.equal(sql.prepare('SELECT draft_gid FROM jill_work_commerce_links WHERE submission_id=?').get(ID).draft_gid,DRAFT);
assert.equal((await ownedRead(ownedArgs)).state,'verified_match');assert.equal(calls.at(-1).variables.id,DRAFT);
// Existing observed ID is authoritative; mismatch is quarantined, never retried.
sql.prepare("UPDATE jill_work_commerce_intents SET state='needs_reconciliation' WHERE submission_id=?").run(ID);
sql.prepare('DELETE FROM jill_work_commerce_links WHERE submission_id=?').run(ID);
draftMutation=d=>({...d,customer:{id:'gid://shopify/Customer/222'}});
assert.equal((await advanceWorkCommerce(engine)).state,'quarantined');assert.equal(creates,0);
assert.equal((await ownedRead(ownedArgs)).state,'upstream_unavailable');
assert.equal((await ownedRead({...ownedArgs,enabled:false})).state,'not_enabled');
assert.equal(sql.prepare('SELECT count(*) n FROM jill_work_commerce_links WHERE order_gid IS NOT NULL').get().n,0);
console.log('PASS authenticated read-only Draft Order adapter: pinned SDK/store/app/Owner scopes, server-owned GID or bounded operation-tag lookup, exact native/correlation readback, not-found vs mismatch/wrong-shop/permission/unavailable, time/body bounds and privacy; canonical source + spent-claim recovery integration never creates on missing/failed reads and quarantines proven mismatch.');

// Reuse this suite's immutable native agreement, Owner registry and SDK fixtures.
const {readAuthorizedWorkOrder,WORK_ORDER_READ}=await import('../services/jill-order-desk/work-order-read.mjs');
const ORDER='gid://shopify/Order/111',LINE='gid://shopify/LineItem/111';
let orderMode='match',mutateOrder=x=>x,orderCalls=0,afterOrder=()=>{};
let orderExpected={...structuredClone(accepted),commerceState:'draft_linked',orderGid:null};
const nativeOrder={cancelledAt:null,id:ORDER,customer:{id:GID},currencyCode:'USD',displayFinancialStatus:'PAID',displayFulfillmentStatus:'PARTIALLY_FULFILLED',
 originalTotalPriceSet:bag(1070),currentTotalPriceSet:bag(1070),
 lineItems:{nodes:[{id:LINE,variant:{id:intent.lines[0].variant_id},quantity:2,
 customAttributes:prepared.variables.input.lineItems[0].customAttributes,originalTotalSet:bag(1000)}],pageInfo:{hasNextPage:false}},
 fulfillments:[{id:'gid://shopify/Fulfillment/111',status:'SUCCESS',trackingInfo:[{company:'Synthetic carrier',number:'SYNTHETIC111'}],
 fulfillmentLineItems:{nodes:[{quantity:1,lineItem:{id:LINE}}],pageInfo:{hasNextPage:false}}}],
 note:'PRIVATE',internal_cost:999,diagnostics:'PRIVATE'};
const orderSession=structuredClone(session);orderSession.scope+=',read_orders';orderSession.onlineAccessInfo.associated_user_scope+=',read_orders';
const orderAdmin={graphql:async(q,o)=>{
 orderCalls++;assert.equal(o.tries,1);assert(o.signal);assert(!/\bmutation\b/.test(q));
 if(q===WORK_QUOTE_SHOP_QUERY)return Response.json({data:identity()});
 assert.equal(q,WORK_ORDER_READ);assert.equal(o.variables.id,DRAFT);
 if(orderMode==='timeout')return new Promise(()=>{});
 if(orderMode==='denied')return new Response('PRIVATE',{status:403});
 if(orderMode==='failed')return new Response('PRIVATE',{status:503});
 let draft={id:DRAFT,customer:{id:GID},tags:[correlation.tag],customAttributes:correlation.customAttributes,order:structuredClone(nativeOrder)};
 if(orderMode==='awaiting')draft.order=null;
 if(orderMode==='missing')draft=null;
 draft=mutateOrder(draft);afterOrder();return Response.json({data:{...identity(),draftOrder:draft}});
}};
const orderArgs={...args,authenticate:{admin:async()=>({session:orderSession,admin:orderAdmin})},readExpected:async()=>structuredClone(orderExpected)};
let r=await readAuthorizedWorkOrder({...orderArgs,enabled:false});assert.equal(r.state,'not_enabled');assert.equal(orderCalls,0);
r=await readAuthorizedWorkOrder(orderArgs);assert.equal(r.state,'verified_match');assert.equal(r.order.financial_status,'PAID');assert.equal(r.order.fulfillment_status,'PARTIALLY_FULFILLED');
assert.equal(r.order.fulfillments[0].items[0].quantity,1);assert.equal(r.can_charge_customer,false);
assert.doesNotMatch(JSON.stringify(r),/PRIVATE|internal_cost|diagnostics|source_sha256|\bnote\b/);
for(const financial of ['AUTHORIZED','EXPIRED','PARTIALLY_PAID','PARTIALLY_REFUNDED','PENDING','REFUNDED','VOIDED']){
 mutateOrder=d=>{d.order.displayFinancialStatus=financial;d.order.currentTotalPriceSet=bag(500);return d;};
 r=await readAuthorizedWorkOrder(orderArgs);assert.equal(r.state,'verified_match');assert.equal(r.order.financial_status,financial);assert.equal(r.order.current_total_cents,500);
}mutateOrder=x=>x;
for(const [mode,state] of [['awaiting','awaiting_order'],['missing','upstream_unavailable'],['denied','permission_denied'],['failed','upstream_unavailable'],['timeout','upstream_unavailable']]){
 orderMode=mode;r=await readAuthorizedWorkOrder({...orderArgs,deadlineMs:5});assert.equal(r.state,state,mode);assert.equal(r.order,null);
}orderMode='match';
for(const change of [d=>d.id='gid://shopify/DraftOrder/222',d=>d.customer.id='gid://shopify/Customer/222',d=>d.customAttributes=[],
 d=>d.order.id='gid://shopify/Order/222',d=>d.order.customer.id='gid://shopify/Customer/222',d=>d.order.currencyCode='CAD',
 d=>d.order.originalTotalPriceSet=bag(1071),d=>d.order.lineItems.nodes[0].quantity=3,
 d=>d.order.lineItems.nodes[0].customAttributes=[],d=>d.order.lineItems.nodes[0].variant.id='gid://shopify/ProductVariant/222',
 d=>d.order.displayFinancialStatus='ASSUMED_PAID',d=>d.order.lineItems.pageInfo.hasNextPage=true,
 d=>d.order.fulfillments[0].fulfillmentLineItems.nodes[0].lineItem.id='gid://shopify/LineItem/999',
 d=>d.order.fulfillments[0].trackingInfo=Array(6).fill({company:null,number:null})]){
 orderExpected.orderGid=ORDER;mutateOrder=d=>{change(d);return d;};assert.equal((await readAuthorizedWorkOrder(orderArgs)).state,'mismatch');
}mutateOrder=x=>x;orderExpected.orderGid=null;
const lacking=structuredClone(orderSession);lacking.onlineAccessInfo.associated_user_scope=scopes;
let count=orderCalls;assert.equal((await readAuthorizedWorkOrder({...orderArgs,authenticate:{admin:async()=>({session:lacking,admin:orderAdmin})}})).state,'permission_denied');assert.equal(orderCalls,count);
afterOrder=()=>{orderExpected.operationId='00000000-0000-0000-0000-000000000222';};assert.equal((await readAuthorizedWorkOrder(orderArgs)).state,'mismatch');afterOrder=()=>{};orderExpected.operationId=OP;
assert.equal((await readAuthorizedWorkOrder({...orderArgs,readExpected:async()=>{throw Error('PRIVATE unavailable source');}})).state,'upstream_unavailable');
console.log('PASS native Shopify paid-order/fulfillment read model: exact linked Draft Order/customer/stamp/immutable lines and original total; native financial/refund/fulfillment facts; bounded tracking, scope denial, unavailable/absent distinction, stale callback and privacy rejection. Mock SDK only; no writes or status authority.');

// Actual canonical consumer + native SDK reader + challenged source + local
// SQLite transactions. Each scenario gets a separate accepted immutable row;
// no production claim, schema or provider operation is executed.
const {reconcileAuthorizedAcceptedWorkOrder:reconcile}=await import('../services/jill-order-desk/work-quote-source-boundary.mjs');
const {reconcileWorkOrder}=await import('../services/jill-order-desk/work-quote-agreement.mjs');
let fixtureIndex=1000;
async function reconciliationFixture(){
 const n=++fixtureIndex,id='jill:reconcile-synthetic-'+n,draftId='gid://shopify/DraftOrder/'+n,orderId='gid://shopify/Order/'+n;
 const op='00000000-0000-0000-0000-'+String(n).padStart(12,'0');
 const snapshot=freezeWorkQuote({submissionId:id,revision:1,source,calculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'});
 await publishWorkQuote({db,frozen:snapshot,operationId:'10000000-0000-0000-0000-'+String(n).padStart(12,'0'),expectedRevision:0,readAuthorizedSource:async()=>source,now:()=>NOW});
 await recordWorkQuoteDecision({db,submissionId:id,operationId:op,revision:1,hash:snapshot.hash,decision:'accept',identity:{shop:SHOP,customerGid:GID},readOwnedSource:async()=>source,nowMs:NOW});
 // Fixture seeds a previously confirmed Draft Order link. No create transport.
 sql.prepare("UPDATE jill_work_commerce_intents SET state='draft_linked',draft_gid=? WHERE submission_id=?").run(draftId,id);
 sql.prepare('INSERT INTO jill_work_commerce_links VALUES (?,?,?,?,?)').run(SHOP,id,draftId,null,snapshot.hash);
 const stamp=workDraftOrderCorrelation({accepted:{...accepted,terms:snapshot.terms,hash:snapshot.hash,operationId:op}});
 const f={id,draftId,orderId,op,snapshot,mode:'match',queryCount:0,sourceCalls:0,after:async()=>{},change:x=>x,
  order:{...structuredClone(nativeOrder),id:orderId},identity:identity(),authority:true};
 f.session=structuredClone(orderSession);
 f.admin={graphql:async(q,options)=>{
  f.queryCount++;assert.equal(options.tries,1);assert(options.signal);assert(!/\bmutation\b/.test(q));
  if(q===WORK_QUOTE_SHOP_QUERY)return Response.json({data:f.identity});
  assert.equal(q,WORK_ORDER_READ);assert.equal(options.variables.id,draftId);
  if(f.mode==='timeout')return new Promise(()=>{});
  if(f.mode==='failed')return new Response('PRIVATE',{status:503});
  if(f.mode==='denied')return new Response('PRIVATE',{status:403});
  const draft=f.mode==='missing'?null:{id:draftId,customer:{id:GID},tags:[stamp.tag],customAttributes:stamp.customAttributes,
   order:f.mode==='awaiting'?null:structuredClone(f.order)};
  const result=f.change(draft);await f.after();return Response.json({data:{...f.identity,draftOrder:result}});
 }};
 f.binding={...binding,backendFetch:async(_url,{body})=>{
  f.sourceCalls++;const p=new URLSearchParams(body);assert.equal(p.get('submission_id'),id);
  const proof={version:1,operation:'custom_order.merchant.owner_binding.result',ok:true,shop:SHOP,submission_id:id,source_revision:4,
   owner_status:'signed_shopify_customer',owner_customer_gid:GID,raw_payload_sha256:source.sha256,verified_at_ms:NOW,nonce:p.get('jill_hq_read_nonce')};
  proof.signature=createHmac('sha256',SECRET).update(['work_quote_owner_binding_v1',SHOP,id,'4',GID,source.sha256,String(NOW),proof.nonce].join('\n')).digest('hex');return Response.json(proof);
 }};
 f.args={...ownedArgs,submissionId:id,operationId:op,binding:f.binding,authenticate:{admin:async()=>({session:f.session,admin:f.admin})}};
 f.run=(more={})=>reconcile({...f.args,...more});
 f.link=()=>sql.prepare('SELECT * FROM jill_work_commerce_links WHERE submission_id=?').get(id);
 f.state=()=>sql.prepare('SELECT state FROM jill_work_commerce_intents WHERE submission_id=?').get(id).state;
 return f;
}
let f=await reconciliationFixture();
assert.equal((await f.run({enabled:false})).state,'not_enabled');assert.equal(f.queryCount+f.sourceCalls,0);assert.equal(f.link().order_gid,null);
const invalidAuth={admin:async()=>{throw Error('PRIVATE bad session');}};
assert.equal((await f.run({authenticate:invalidAuth})).state,'unavailable');assert.equal(f.queryCount+f.sourceCalls,0);
f.session.onlineAccessInfo.associated_user.account_owner=false;
assert.equal((await f.run()).state,'permission_denied');assert.equal(f.queryCount+f.sourceCalls,0);f.session=structuredClone(orderSession);
for(const [mode,state] of [['awaiting','awaiting_shopify_checkout'],['missing','unavailable'],['failed','unavailable'],['denied','unavailable'],['timeout','unavailable']]){
 f.mode=mode;const x=await f.run({deadlineMs:5});assert.equal(x.state,state,mode);assert.equal(f.link().order_gid,null);assert.equal(f.state(),'draft_linked');assert(!Object.hasOwn(x,'financial_status'));
}f.mode='match';
let confirmed=await f.run();assert.equal(confirmed.state,'shopify_order_verified');assert.equal(confirmed.order_gid,f.orderId);assert.equal(confirmed.financial_status,'PAID');assert.equal(confirmed.fulfillment_status,'PARTIALLY_FULFILLED');assert.equal(confirmed.cancelled_at,null);assert.deepEqual(confirmed.fulfillments[0].tracking,[{company:'Synthetic carrier',number:'SYNTHETIC111'}]);assert.equal(confirmed.can_charge_customer,false);
assert.equal((await f.run()).state,'shopify_order_verified','same operation callback remains idempotent');
for(const [financial,fulfillment,cancelled] of [['PENDING','UNFULFILLED',null],['PARTIALLY_PAID','UNFULFILLED',null],['PAID','FULFILLED',null],['PARTIALLY_REFUNDED','PARTIALLY_FULFILLED',null],['REFUNDED','UNFULFILLED','2026-11-14T10:00:00Z']]){
 f.order.displayFinancialStatus=financial;f.order.displayFulfillmentStatus=fulfillment;f.order.cancelledAt=cancelled;f.order.currentTotalPriceSet=bag(financial==='REFUNDED'?0:1070);
 const x=await f.run();assert.equal(x.state,'shopify_order_verified');assert.equal(x.financial_status,financial);assert.equal(x.fulfillment_status,fulfillment);assert.equal(x.cancelled_at,cancelled);assert.equal(f.link().order_gid,f.orderId);
}
assert.doesNotMatch(JSON.stringify(await f.run()),/PRIVATE|internal_cost|diagnostics|source_sha256/);
assert.deepEqual(sql.prepare('PRAGMA table_info(jill_work_commerce_links)').all().map(x=>x.name),['shop','submission_id','draft_gid','order_gid','quote_sha256'],'no stored payment or fulfillment states');
f=await reconciliationFixture();const parallel=await Promise.all([f.run(),f.run()]);assert(parallel.every(x=>x.state==='shopify_order_verified'));assert.equal(f.link().order_gid,f.orderId);
// A late conflicting authenticated response cannot replace an established ID.
f=await reconciliationFixture();let enter,release;const entered=new Promise(r=>enter=r),released=new Promise(r=>release=r);let readNumber=0;
f.after=async()=>{if(++readNumber===1){enter();await released;}};
const late=f.run();await entered;const firstId=f.orderId;f.order.id='gid://shopify/Order/999991';
assert.equal((await f.run()).state,'shopify_order_verified');release();assert.equal((await late).state,'quarantined');assert.equal(f.link().order_gid,'gid://shopify/Order/999991');assert.equal(f.state(),'quarantined');assert.notEqual(f.link().order_gid,firstId);
assert.equal((await f.run()).state,'quarantined','quarantine never clears itself');
for(const change of [d=>d.customer.id='gid://shopify/Customer/222',d=>d.order.id='gid://shopify/Order/999992',d=>d.order.cancelledAt='not-a-date']){
 f=await reconciliationFixture();await f.run();f.change=d=>{change(d);return d;};assert.equal((await f.run()).state,'quarantined');assert.equal(f.link().order_gid,f.orderId);
}
f=await reconciliationFixture();f.identity.shop.myshopifyDomain='foreign.myshopify.com';assert.equal((await f.run()).state,'quarantined');assert.equal(f.link().order_gid,null);
// Consumer CAS must detect an intervening link, not merely ignore changes=0.
f=await reconciliationFixture();let raced=false;const fixture=f;
const racingDb={...db,prepare(text){const statement=db.prepare(text);if(!text.startsWith('UPDATE jill_work_commerce_links SET order_gid='))return statement;
 return {bind(...v){const bound=statement.bind(...v);return {...bound,run:async()=>{
  if(!raced){raced=true;sql.prepare('UPDATE jill_work_commerce_links SET order_gid=? WHERE submission_id=?').run('gid://shopify/Order/999993',fixture.id);}
  return bound.run();
 }};}};
}};
assert.equal((await f.run({db:racingDb})).state,'quarantined');assert.equal(f.link().order_gid,'gid://shopify/Order/999993');
// Final read catches quarantine after a successful UPDATE acknowledgment.
f=await reconciliationFixture();const afterFixture=f;
const afterDb={...db,prepare(text){const statement=db.prepare(text);if(!text.startsWith('UPDATE jill_work_commerce_links SET order_gid='))return statement;
 return {bind(...v){const bound=statement.bind(...v);return {...bound,run:async()=>{const x=await bound.run();sql.prepare("UPDATE jill_work_commerce_intents SET state='quarantined' WHERE submission_id=?").run(afterFixture.id);return x;}};}};
}};
assert.equal((await f.run({db:afterDb})).state,'quarantined');assert.equal(f.state(),'quarantined');
// A receipt/head change while an SDK callback is pending never links its ID.
f=await reconciliationFixture();const staleFixture=f;f.after=async()=>{sql.prepare('UPDATE jill_work_quote_heads SET revision=2 WHERE submission_id=?').run(staleFixture.id);};
assert.equal((await f.run()).state,'unavailable');assert.equal(f.link().order_gid,null);
// Missing callback proof is unavailable, never checkout or payment success.
f=await reconciliationFixture();assert.equal((await reconcileWorkOrder({db,submissionId:f.id,readDraft:async()=>null,readOrder:async()=>{throw Error('must not run');}})).state,'unavailable');assert.equal(f.link().order_gid,null);
sql.close();
console.log('PASS canonical native Order reconciliation: authenticated source → SDK readback → existing consumer/link; paid/pending/partial/refund/cancellation/fulfillment facts, OFF/denial/read outages, exact receipt/revision/shop/GIDs, duplicate/concurrent callbacks, CAS races, late conflicting IDs and sticky quarantine; no financial/status storage or provider writes.');
