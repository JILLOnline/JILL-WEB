import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {SHOP,APP,GID,ID,DRAFT,NOW,OP,source,frozen,accepted,rawDraft,db,sql,seed} from './fixtures/work-commerce.mjs';
import {prepareWorkInvoice,claimWorkInvoice,reconcileWorkInvoice,readWorkInvoiceAcknowledgment} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {dispatchAuthorizedWorkInvoice,inspectAuthorizedWorkInvoice,reconcileAuthorizedWorkInvoice} from '../services/jill-order-desk/work-quote-source-boundary.mjs';
import {WORK_DRAFT_INVOICE_READ} from '../services/jill-order-desk/work-draft-order-read.mjs';
import {WORK_QUOTE_SHOP_QUERY} from '../services/jill-order-desk/work-quote-calculation.mjs';
await seed();const linked={...accepted,commerceState:'draft_linked',orderGid:null};
const invoiceOp='20000000-0000-0000-0000-000000000111',sent='2026-11-14T12:00:10Z';
const invoice={status:'OPEN',recipient:'synthetic@example.invalid',sent_at:null,order_gid:null};
const normalized={id:DRAFT,customer_gid:GID,submission_id:ID,quote_hash:frozen.hash,operation_id:OP,
 input_sha256:frozen.terms.calculation_input_sha256,totals:frozen.terms.totals,invoice};
const prepared=prepareWorkInvoice({accepted:linked,draft:normalized,staffId:'123',nowMs:NOW});
const claim=more=>claimWorkInvoice({db,prepared,operationId:invoiceOp,reviewedFingerprint:prepared.input_sha256,nowMs:NOW,...more});
const row=()=>sql.prepare('SELECT * FROM jill_work_invoice_receipts').get();
const ack=readWorkInvoiceAcknowledgment({prepared,operationId:invoiceOp,result:{data:{draftOrderInvoiceSend:{userErrors:[],draftOrder:{id:DRAFT,invoiceSentAt:sent}}}}});assert.equal(ack.confirmed,false);
const observed=()=>({state:'verified_match',accepted:linked,draft:{...normalized,invoice:{...invoice,status:'INVOICE_SENT',sent_at:sent}}});
const reconcile=more=>reconcileWorkInvoice({db,submissionId:ID,operationId:invoiceOp,readInvoice:async()=>observed(),...more});
async function scenario(fn){sql.exec('SAVEPOINT isolated_invoice_fixture');try{await fn();}finally{sql.exec('ROLLBACK TO isolated_invoice_fixture; RELEASE isolated_invoice_fixture');}}
await scenario(async()=>{
 const results=await Promise.all([claim(),claim()]);assert.equal(results.filter(x=>x.claimed).length,1);
 assert.equal((await claim()).claimed,false);assert.equal(row().state,'pending');
 assert.equal((await reconcile()).state,'pending','native sent timestamp without exact ACK cannot confirm');
 assert.equal((await reconcile({ack,readInvoice:async()=>{throw Error('lost authenticated response');}})).state,'pending');assert.equal(row().ack_sent_at,sent);
 assert.equal((await claim()).claimed,false,'restart never reclaims uncertain send');
 assert.equal((await reconcile()).state,'confirmed');assert.equal((await reconcile()).state,'confirmed');
 assert.doesNotMatch(JSON.stringify(row()),/synthetic@example|PRIVATE/);
});
await scenario(async()=>{await claim();assert.equal((await reconcile({ack,readInvoice:async()=>({state:'unavailable'})})).state,'pending');assert.equal((await reconcile({ack:{...ack,sent_at:'2026-11-14T12:00:11Z'}})).state,'quarantined');assert.equal((await claim()).state,'quarantined');});
await scenario(async()=>{await claim();assert.equal((await claim({operationId:'20000000-0000-0000-0000-000000000222'})).state,'quarantined');});
await scenario(async()=>{sql.prepare('UPDATE jill_work_quote_heads SET revision=2').run();assert.equal((await claim()).claimed,false);assert.equal(row(),undefined);});
await scenario(async()=>{await assert.rejects(claim({reviewedFingerprint:'a'.repeat(64)}),/invoice_unverified/);await assert.rejects(claim({nowMs:NOW+31000}),/invoice_unverified/);});
for(const change of [a=>a.orderGid='gid://shopify/Order/1',a=>a.commerceState='needs_reconciliation',a=>a.terms={...a.terms,revision:2}]){const a=structuredClone(linked);change(a);assert.throws(()=>prepareWorkInvoice({accepted:a,draft:normalized,staffId:'123',nowMs:NOW}),/invoice_ineligible/);}
assert.throws(()=>prepareWorkInvoice({accepted:linked,draft:normalized,staffId:'123',nowMs:NOW+3600001}),/invoice_ineligible/);
await scenario(async()=>{await claim();const bad=observed();bad.draft.invoice.recipient='other@example.invalid';assert.equal((await reconcile({ack,readInvoice:async()=>bad})).state,'quarantined');});
await scenario(async()=>{await claim();const bad=observed();bad.accepted={...linked,terms:{...linked.terms,revision:2}};assert.equal((await reconcile({ack,readInvoice:async()=>bad})).state,'quarantined');});
let sdkCalls=0,proofCalls=0,native={...structuredClone(rawDraft),status:'OPEN',email:invoice.recipient,invoiceSentAt:null,order:null};
const scopes='read_draft_orders,read_customers,read_products,read_orders,write_draft_orders';
const session={shop:SHOP,isOnline:true,scope:scopes,expires:new Date(Date.now()+3600000),onlineAccessInfo:{associated_user:{id:123,account_owner:true},associated_user_scope:scopes}};
const identity={shop:{myshopifyDomain:SHOP,currencyCode:'USD'},currentAppInstallation:{app:{apiKey:APP}}};
const authenticate={admin:async()=>({session,admin:{graphql:async(q)=>{sdkCalls++;assert(!/\bmutation\b/.test(q));assert([WORK_QUOTE_SHOP_QUERY,WORK_DRAFT_INVOICE_READ].includes(q));return Response.json({data:q===WORK_QUOTE_SHOP_QUERY?identity:{...identity,draftOrder:native}});}}})};
const secret='synthetic-owner-proof-secret-at-least-32';
const binding={approvedEndpoint:'https://script.google.com/macros/s/AKfycbSyntheticDraftReadOwnerProof12345/exec',secret,backendFetch:async(_,{body})=>{
 proofCalls++;const p=new URLSearchParams(body),proof={version:1,operation:'custom_order.merchant.owner_binding.result',ok:true,shop:SHOP,submission_id:ID,source_revision:3,owner_status:'signed_shopify_customer',owner_customer_gid:GID,raw_payload_sha256:source.sha256,verified_at_ms:NOW,nonce:p.get('jill_hq_read_nonce')};
 proof.signature=createHmac('sha256',secret).update(['work_quote_owner_binding_v1',SHOP,ID,'3',GID,source.sha256,String(NOW),proof.nonce].join('\n')).digest('hex');return Response.json(proof);
}};
const args={enabled:true,request:new Request('https://synthetic.invalid'),authenticate,db,submissionId:ID,quoteRevision:1,operationId:OP,sourceRevision:3,binding,now:()=>NOW,makeNonce:()=>String(++proofCalls).padStart(32,'0')};
assert.equal((await dispatchAuthorizedWorkInvoice({...args,policy:{enabled:true}})).state,'policy_off');assert.equal(sdkCalls+proofCalls,0);assert.equal(row(),undefined);
assert.equal((await inspectAuthorizedWorkInvoice({...args,enabled:false})).state,'not_enabled');
assert.equal((await inspectAuthorizedWorkInvoice(args)).state,'eligible');
session.onlineAccessInfo.associated_user_scope=scopes.replace(',read_orders','');assert.notEqual((await inspectAuthorizedWorkInvoice(args)).state,'eligible');session.onlineAccessInfo.associated_user_scope=scopes;
await scenario(async()=>{await claim();native={...native,status:'INVOICE_SENT',invoiceSentAt:sent};assert.equal((await reconcileAuthorizedWorkInvoice({...args,invoiceOperationId:invoiceOp,ack})).state,'confirmed');});
sql.close();console.log('PASS invoice eligibility/receipts/readback: canonical OFF policy, exact native input/recipient review, one spent claim across concurrency/restart, stale/expired denial, ACK-only and lost-ACK pending, authenticated native confirmation, conflict quarantine and privacy; mock SDK + isolated SQLite only.');
