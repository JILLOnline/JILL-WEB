import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {freezeWorkQuote,publishWorkQuote,readOwnedWorkQuote,agreementHash,
  normalizeWorkQuoteAddress} from '../services/jill-order-desk/work-quote-agreement.mjs';
import {projectOwnedWorkQuotePreview} from '../shared/work-owned-quote-preview.mjs';
// Existing inert schema, exclusively in memory; no provider or disk database.
const sqlite=new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../services/jill-order-desk/quote-proposals/0009_work_quote_agreements.sql',import.meta.url),'utf8'));
const db={prepare(sql){return {bind(...args){return {
  first:async()=>sqlite.prepare(sql).get(...args)??null,
  run:async()=>sqlite.prepare(sql).run(...args),
  execute:()=>sqlite.prepare(sql).run(...args),
};}};},async batch(statements){
  sqlite.exec('BEGIN');
  try{const results=statements.map(s=>s.execute());sqlite.exec('COMMIT');return results;}
  catch(error){sqlite.exec('ROLLBACK');throw error;}
}};
const shop='jill-work.myshopify.com',customer='gid://shopify/Customer/111';
const submissionId='jill:publication-test-111',nowMs=1794657600000;
const source={customer_gid:customer,revision:3,sha256:'a'.repeat(64)};
const address=normalizeWorkQuoteAddress({address1:'1 Synthetic Way',city:'Test',zip:'32218',countryCode:'US'});
const calculation={shop,customer_gid:customer,currency:'USD',input_sha256:'b'.repeat(64),
  address_sha256:agreementHash(address),address,shipping_title:'Pickup',calculated_at_ms:nowMs,
  lines:[{variant_id:'gid://shopify/ProductVariant/111',quantity:2,subtotal_cents:1000,options:'Synthetic'}],
  fulfillment:'pickup',shipping_cents:0,tax_cents:0,discount_cents:0,total_cents:1000,
  internal_cost:123,staff_notes:'PRIVATE',diagnostics:{secret:'PRIVATE'}};
const freeze=(revision=1,extra={})=>freezeWorkQuote({submissionId,revision,source,calculation,
  expiresAtMs:nowMs+3600000,nowMs,staffId:'123',...extra});
const operation=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const args={db,readAuthorizedSource:async input=>{
  assert.deepEqual(input,{submissionId,staffId:'123'});return source;
},now:()=>nowMs};
const read={db,submissionId,identity:{shop,customerGid:customer},readOwnedSource:async()=>source,nowMs};
const view=async(extra={})=>projectOwnedWorkQuotePreview(await readOwnedWorkQuote({...read,...extra}));
assert.equal((await view()).state,'no_quote','draft/frozen terms are not a publication');
const q1=freeze();assert.doesNotMatch(q1.json,/PRIVATE|internal_cost|diagnostics/);
await assert.rejects(()=>publishWorkQuote({db,frozen:q1,operationId:operation(1),expectedRevision:0}),/publication_unauthorized/);
for(const denied of [async()=>null,async()=>({...source,customer_gid:'gid://shopify/Customer/222'}),
  async()=>{throw Error('denied');}]){
  await assert.rejects(()=>publishWorkQuote({...args,readAuthorizedSource:denied,frozen:q1,operationId:operation(1),expectedRevision:0}));
}
for(const changed of [{...source,revision:4},{...source,sha256:'c'.repeat(64)}])
  await assert.rejects(()=>publishWorkQuote({...args,readAuthorizedSource:async()=>changed,frozen:q1,operationId:operation(1),expectedRevision:0}),/publication_source_changed/);
await assert.rejects(()=>publishWorkQuote({...args,now:()=>nowMs+31000,frozen:q1,operationId:operation(1),expectedRevision:0}),/publication_expired/);
let clock=nowMs;
await assert.rejects(()=>publishWorkQuote({...args,readAuthorizedSource:async()=>{clock+=31000;return source;},
  now:()=>clock,frozen:q1,operationId:operation(1),expectedRevision:0}),/publication_expired/,
  'freshness is checked after asynchronous authorization, not on entry');
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_quote_heads').get().n,0,'denials perform no publication writes');
// Both retry lookups observe absence before their serialized atomic batches.
const receipt=await Promise.all([1,2].map(()=>publishWorkQuote({...args,frozen:q1,operationId:operation(1),expectedRevision:0})));
assert.deepEqual(receipt[0],receipt[1]);
assert.equal(sqlite.prepare('SELECT count(*) n FROM jill_work_quote_publications').get().n,1);
assert.equal((await view()).state,'available');
assert.doesNotMatch(JSON.stringify(await view()),/PRIVATE|staff|source_|customer_gid|address|options|diagnostic/);
assert.deepEqual((await view()).quote.totals,{items_cents:1000,shipping_cents:0,tax_cents:0,discount_cents:0,total_cents:1000});
assert.equal((await view({nowMs:nowMs+3600000})).state,'expired');
assert.equal((await view({nowMs:nowMs+3600000})).can_accept,false);
assert.equal((await view({readOwnedSource:async()=>({...source,revision:4})})).state,'source_changed');
const noDb={prepare(){throw Error('must authorize before database');}};
await assert.rejects(()=>readOwnedWorkQuote({...read,db:noDb,identity:{shop,customerGid:'gid://shopify/Customer/222'}}),/owner_unverified/);
await assert.rejects(()=>readOwnedWorkQuote({...read,db:noDb,identity:{shop:'foreign.myshopify.com',customerGid:customer}}),/unauthorized/);
assert.equal((await view({identity:{shop,customerGid:'gid://shopify/Customer/222'},readOwnedSource:async()=>({...source,customer_gid:'gid://shopify/Customer/222'})})).state,'no_quote');
// Mutation during an authorization await cannot alter the checked snapshot.
const mutable=freeze(2);let release;
const pending=publishWorkQuote({...args,frozen:mutable,operationId:operation(2),expectedRevision:1,
  readAuthorizedSource:()=>new Promise(resolve=>{release=resolve;})});
mutable.terms.totals.total_cents=999;mutable.hash='d'.repeat(64);release(source);
await pending;assert.equal((await view()).quote.totals.total_cents,1000);
// Old receipts never roll back the authoritative head, including after source advances.
await publishWorkQuote({...args,frozen:q1,operationId:operation(1),expectedRevision:0,
  readAuthorizedSource:async()=>({...source,revision:4}),now:()=>nowMs+90000});
assert.equal((await view()).quote.revision,2);
await assert.rejects(()=>publishWorkQuote({...args,frozen:freeze(2),operationId:operation(3),expectedRevision:1}),/publication_revision_changed/);
await assert.rejects(()=>publishWorkQuote({...args,frozen:freeze(2),operationId:operation(1),expectedRevision:1}),/operation_conflict/);
// Cross-request operation collision must not advance the losing head.
const other='jill:publication-test-222';
const collision=await Promise.allSettled([
  publishWorkQuote({...args,frozen:freeze(3),operationId:operation(4),expectedRevision:2}),
  publishWorkQuote({...args,readAuthorizedSource:async()=>source,frozen:freeze(1,{submissionId:other}),operationId:operation(4),expectedRevision:0}),
]);
assert.equal(collision.filter(x=>x.status==='fulfilled').length,1);
assert.equal(sqlite.prepare('SELECT revision FROM jill_work_quote_heads WHERE submission_id=?').get(other).revision,0);
assert.equal((await view()).quote.revision,3);
// Atomic failure leaves no head advance or snapshot; no acceptance/commerce side effects.
await assert.rejects(()=>publishWorkQuote({...args,db:{prepare:db.prepare,batch:s=>db.batch([...s,{execute(){throw Error('atomic failure');}}])},frozen:freeze(4),operationId:operation(5),expectedRevision:3}),/atomic failure/);
assert.equal((await view()).quote.revision,3);
for(const table of ['jill_work_quote_acceptances','jill_work_commerce_intents','jill_work_commerce_links'])
  assert.equal(sqlite.prepare(`SELECT count(*) n FROM ${table}`).get().n,0);
sqlite.close();
console.log('PASS quote publication/readback: source/staff callback required before writes; exact revision/hash, privacy allowlist, concurrent retries, stale/conflicting operations, mutation races, owned/expired reads, atomic rollback; no acceptance or commerce.');
