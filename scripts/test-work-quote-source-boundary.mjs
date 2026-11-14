import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {publishAuthorizedWorkQuote as publish,readAuthenticatedWorkQuote as read,
  recordAuthenticatedWorkQuoteDecision as decide} from '../services/jill-order-desk/work-quote-source-boundary.mjs';
import {freezeWorkQuote,agreementHash,normalizeWorkQuoteAddress} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {projectOwnedWorkQuotePreview} from '../shared/work-owned-quote-preview.mjs';
const shop='jill-work.myshopify.com',app='f8e1ebdbae84490dc8ea5b133637e6c0';
const gid='gid://shopify/Customer/111',other='gid://shopify/Customer/222';
const secret='synthetic-owner-binding-key-not-a-credential';
const appSecret='synthetic-customer-token-key-not-a-credential';
const NOW=1794657600000;let clock=NOW,proofCalls=0,authCalls=0,nonce=0;
const now=()=>clock,makeNonce=()=>String(++nonce).padStart(32,'0');
const authority={shop,environment:'WORK',app_client_id:app,owner_staff_id:'123',policy_version:1};
const session={shop,isOnline:true,scope:'',expires:new Date(Date.now()+3600000),
  onlineAccessInfo:{associated_user:{id:123,account_owner:true},associated_user_scope:''}};
const authenticate={admin:async()=>{authCalls++;return {session};}};
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
sqlite.exec(readFileSync(new URL('../services/jill-order-desk/quote-proposals/0009_work_quote_agreements.sql',import.meta.url),'utf8'));
let authorityAvailable=true;
const db={prepare(sql){return {bind(...values){return {
  first:async()=>sql.includes('FROM jill_merchant_authority')?(authorityAvailable?authority:null):
    sql.includes('FROM jill_merchant_grants')?null:sqlite.prepare(sql).get(...values)??null,
  execute:()=>sqlite.prepare(sql).run(...values),
};}};},async batch(statements){sqlite.exec('BEGIN');try{
  const result=statements.map(s=>s.execute());sqlite.exec('COMMIT');return result;
}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
const sources=new Map();
let mutateProof=x=>x,afterProof=()=>{};
const backendFetch=async(_url,{body})=>{
  proofCalls++;const fields=new URLSearchParams(body),id=fields.get('submission_id');
  const source=sources.get(id);
  assert(source,'fixture canonical request must exist');
  const expected=createHmac('sha256',secret).update(['merchant_owner_binding_request_v1',shop,id,
    fields.get('source_revision'),fields.get('jill_hq_read_ts'),fields.get('jill_hq_read_nonce')].join('\n')).digest('hex');
  assert.equal(fields.get('jill_hq_read_sig'),expected);
  if(source.revision!==Number(fields.get('source_revision')))return Response.json({ok:false});
  let proof={version:1,operation:'custom_order.merchant.owner_binding.result',ok:true,shop,
    submission_id:id,source_revision:source.revision,owner_status:'signed_shopify_customer',
    owner_customer_gid:source.customer_gid,raw_payload_sha256:source.sha256,
    verified_at_ms:clock,nonce:fields.get('jill_hq_read_nonce')};
  proof.signature=createHmac('sha256',secret).update(['work_quote_owner_binding_v1',shop,id,
    String(proof.source_revision),proof.owner_customer_gid,proof.raw_payload_sha256,
    String(proof.verified_at_ms),proof.nonce].join('\n')).digest('hex');
  proof=mutateProof(proof);afterProof();return Response.json(proof);
};
const binding={approvedEndpoint:'https://script.google.com/macros/s/AKfycbSyntheticUnpublishedOwnerBinding123456/exec',secret,backendFetch};
const address=normalizeWorkQuoteAddress({address1:'1 Synthetic Way',city:'Test',zip:'32218',countryCode:'US'});
const calculation={shop,customer_gid:gid,currency:'USD',input_sha256:'b'.repeat(64),
 address_sha256:agreementHash(address),address,shipping_title:'Pickup',calculated_at_ms:NOW,
 lines:[{variant_id:'gid://shopify/ProductVariant/111',quantity:1,subtotal_cents:1000,options:'Synthetic'}],
 fulfillment:'pickup',shipping_cents:0,tax_cents:0,discount_cents:0,total_cents:1000};
const op=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
function fixture(id){sources.set(id,{customer_gid:gid,revision:3,sha256:'a'.repeat(64)});
 return freezeWorkQuote({submissionId:id,revision:1,source:sources.get(id),calculation,
  nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'});}
function token(customer=gid,overrides={}){
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const data=encode({alg:'HS256',typ:'JWT'})+'.'+encode({aud:app,dest:shop,sub:customer,
  iat:Math.floor(NOW/1000),nbf:Math.floor(NOW/1000),exp:Math.floor(NOW/1000)+300,jti:'synthetic-session',...overrides});
 return data+'.'+createHmac('sha256',appSecret).update(data).digest('base64url');
}
const request=(customer=gid,overrides={})=>new Request('https://synthetic.invalid/quote',{
 headers:{authorization:'Bearer '+token(customer,overrides)}});
const base={enabled:true,db,binding,now,makeNonce};
const id='jill:source-boundary-111',frozen=fixture(id);
const pub={...base,request:new Request('https://synthetic.invalid/quote'),authenticate,
 frozen,operationId:op(1),expectedRevision:0};
const own={...base,request:request(),appSecret,submissionId:id,sourceRevision:3};
const command={...own,decision:'request_changes',operationId:op(100),revision:1,hash:frozen.hash,currency:'USD',totalCents:1000};
// OFF must perform no SDK, proof reads or database operations, for all commands.
for(const fn of [publish,read,decide])assert.equal((await fn({...base,enabled:false})).state,'not_enabled');
assert.equal(authCalls+proofCalls,0);
assert.equal((await read(own)).state,'no_quote');
for(const badSession of [{...session,shop:'foreign.myshopify.com'},{...session,isOnline:false},
 {...session,expires:new Date(0)},
 {...session,onlineAccessInfo:{...session.onlineAccessInfo,associated_user:{id:456,account_owner:false}}}]){
 const count=proofCalls;
 await assert.rejects(()=>publish({...pub,authenticate:{admin:async()=>({session:badSession})}}));
 assert.equal(proofCalls,count,'deny merchant before canonical proof');
}
await assert.rejects(()=>publish({...pub,frozen:{...frozen,staffId:'456'}}));
for(const mutation of [p=>({...p,owner_customer_gid:other}),p=>({...p,raw_payload_sha256:'c'.repeat(64)}),
 p=>({...p,source_revision:4}),p=>({...p,nonce:'x'.repeat(32)}),p=>({...p,signature:'0'.repeat(64)}),
 p=>({...p,verified_at_ms:NOW-120001}),p=>({...p,shop:'foreign.myshopify.com'})]){
 mutateProof=mutation;await assert.rejects(()=>publish(pub));
}mutateProof=x=>x;
const source=sources.get(id);
source.sha256='c'.repeat(64);await assert.rejects(()=>publish(pub),/publication_source_changed/);source.sha256='a'.repeat(64);
source.revision=4;await assert.rejects(()=>publish(pub));source.revision=3;
afterProof=()=>{authorityAvailable=false;};await assert.rejects(()=>publish(pub));
authorityAvailable=true;afterProof=()=>{};
await assert.rejects(()=>publish({...pub,binding:{...binding,backendFetch:async()=>{throw Error('unavailable');}}}));
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_quote_publications').get().n,0);
const receipts=await Promise.all([publish(pub),publish(pub)]);assert.deepEqual(receipts[0],receipts[1]);
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_quote_publications').get().n,1);
const visible=await read(own);assert.equal(visible.state,'available');
assert.doesNotMatch(JSON.stringify(visible),/customer_gid|source_sha|raw_payload|address|staff|signature|nonce/);
const unavailable={prepare(){throw Error('private database must not be read');}};
await assert.rejects(()=>read({...own,db:unavailable,request:request(other)}),/access_denied/);
await assert.rejects(()=>read({...own,db:unavailable,request:new Request('https://synthetic.invalid')}));
await assert.rejects(()=>read({...own,request:request(gid,{exp:Math.floor(NOW/1000)-1})}));
afterProof=()=>{clock=NOW+301000;};await assert.rejects(()=>read(own));clock=NOW;afterProof=()=>{};
// The expiration check uses the clock after private source/database awaits.
const expiring=fixture('jill:source-boundary-expiry');
const short=freezeWorkQuote({submissionId:expiring.terms.submission_id,revision:1,
 source:sources.get(expiring.terms.submission_id),calculation,nowMs:NOW,expiresAtMs:NOW+1000,staffId:'123'});
await publish({...pub,frozen:short,operationId:op(2)});
afterProof=()=>{clock=NOW+2000;};assert.equal((await read({...own,submissionId:short.terms.submission_id})).state,'expired');
clock=NOW;afterProof=()=>{};
// Expiry during a database await must also deny before any decision write.
const delayedDb={...db,prepare(sql){return {bind(...values){const bound=db.prepare(sql).bind(...values);
 return {...bound,first:async()=>{const result=await bound.first();
  if(sql.includes('SELECT * FROM jill_work_quote_publications'))clock=NOW+301000;
  return result;
 }};
}};}};
await assert.rejects(()=>decide({...command,db:delayedDb}));clock=NOW;
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_quote_decisions').get().n,0);
// Decisions: exact customer + source + immutable revision/hash/total/currency.
for(const override of [{request:request(other)},{hash:'d'.repeat(64)},{revision:2},
 {currency:'CAD'},{totalCents:999},{decision:'pay'},{sourceRevision:2}])
 await assert.rejects(()=>decide({...command,...override}));
const changed=await decide(command);assert.equal(changed.state,'recorded');
assert.equal((await decide(command)).duplicate,true);
assert.equal((await read(own)).decision.kind,'request_changes');
await assert.rejects(()=>decide({...command,decision:'accept',operationId:op(101)}),/acceptance_conflict/);
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_commerce_intents').get().n,0);
// A revised immutable publication allows one new decision, leaving old receipt unchanged.
const q2=freezeWorkQuote({submissionId:id,revision:2,source,calculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'});
await publish({...pub,frozen:q2,expectedRevision:1,operationId:op(3)});
assert.equal((await read(own)).decision,undefined);
assert.equal((await decide(command)).duplicate,true,'old operation readback never affects new quote');
await assert.rejects(()=>decide({...command,decision:'decline',operationId:op(102)}));
const decline={...command,revision:2,hash:q2.hash,decision:'decline',operationId:op(103)};
const concurrent=await Promise.all([decide(decline),decide(decline)]);
assert.equal(concurrent[0].operation_id,concurrent[1].operation_id);
assert.equal((await read(own)).decision.kind,'decline');
// Accept uses existing acceptance/outbox, with no downstream execution.
const acceptedId='jill:source-boundary-accept',accepted=fixture(acceptedId);
await publish({...pub,frozen:accepted,operationId:op(4)});
const accept={...command,submissionId:acceptedId,hash:accepted.hash,decision:'accept',operationId:op(104)};
assert.equal((await decide(accept)).state,'processing');
assert.equal((await decide(accept)).duplicate,true);
assert.equal((await read({...own,submissionId:acceptedId})).state,'accepted');
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_quote_acceptances').get().n,1);
assert.equal(sqlite.prepare('SELECT state FROM jill_work_commerce_intents').get().state,'accepted_pending_event');
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_commerce_links').get().n,0);
await assert.rejects(()=>publish({...pub,frozen:freezeWorkQuote({submissionId:acceptedId,revision:2,source:sources.get(acceptedId),calculation,nowMs:NOW,expiresAtMs:NOW+3600000,staffId:'123'}),expectedRevision:1,operationId:op(5)}));
assert.throws(()=>projectOwnedWorkQuotePreview({...visible,decision:{kind:'decline',operation_id:op(8),revision:2,hash:visible.quote.hash}}));
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_quote_decisions').get().n,3);
sqlite.close();
console.log('PASS default-OFF private quote composition: verified Owner/account boundaries, signed canonical revision/fingerprint, tamper/replay/wrong-owner/outage/expiry denial, immutable publication/readback; Accept/Request Changes/Decline exact-operation receipts, revision conflicts, no external commerce actions.');
