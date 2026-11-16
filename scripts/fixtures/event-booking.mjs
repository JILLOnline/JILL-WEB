// Test-only SQLite provider. No production schema, D1 binding or policy choice.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash,createHmac} from 'node:crypto';
import {normalizeWorkEventInquiry,exchangeWorkEventInquiry,workEventQuoteSource} from '../../backend/work-event-intake.mjs';
import {freezeWorkQuote,publishWorkQuote,recordWorkQuoteDecision} from '../../services/jill-order-desk/work-quote-agreement.mjs';
import {frozen as priceFixture} from './work-commerce.mjs';
export const NOW=1794744000000,SHOP='jill-work.myshopify.com',A='gid://shopify/Customer/111';
const APP='f8e1ebdbae84490dc8ea5b133637e6c0',secret='synthetic-booking-source-proof-secret-not-real',appSecret='different-synthetic-booking-jwt-secret-not-real';
export const uuid=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const sha=x=>createHash('sha256').update(x).digest('hex');
export const VENUES={a:{name:'Hall A',address:'1 Synthetic Way',city:'Jacksonville',access_notes:''},b:{name:'Hall B',address:'2 Synthetic Way',city:'Ocala',access_notes:''}};
const local=minutes=>new Date(Date.UTC(2027,1,20,10,minutes)).toISOString().slice(0,19)+'-05:00';
export function eventFixture(n,start=0,duration=60,venue='a'){
 const inquiry=normalizeWorkEventInquiry({version:1,request_kind:'event_service',request_id:'jill:event:'+uuid(n),operation_id:uuid(n+100),
  requested:{start_at:local(start),end_at:local(start+duration),time_zone:'America/New_York'},venue:VENUES[venue],services:['balloons'],contact:{name:'Fixture',email:'fixture@example.invalid',phone:'',organization:''},notes:''});
 return {inquiry,sourceHash:sha('canonical synthetic event '+JSON.stringify(inquiry)),acceptanceOperationId:uuid(n+200),agreementRevision:1};
}
export async function proofFor(event,clock=NOW){
 const t=Math.floor(clock/1000),h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),p=Buffer.from(JSON.stringify({aud:APP,dest:SHOP,sub:A,iat:t-60,nbf:t-60,exp:t+240,jti:'synthetic-booking-reference'})).toString('base64url');
 const jwt=h+'.'+p+'.'+createHmac('sha256',appSecret).update(h+'.'+p).digest('base64url');
 return exchangeWorkEventInquiry({enabled:true,action:'read',request:new Request('https://synthetic.invalid',{headers:{Authorization:'Bearer '+jwt}}),appSecret,secret,rateLimit:async()=>true,
  requestId:event.inquiry.request_id,operationId:uuid(99999),now:()=>clock,makeNonce:()=>('N'.repeat(32)),transport:async command=>{
   const r={version:1,operation:'event_service.receipt',state:'present',shop:SHOP,request_id:command.request_id,operation_id:command.operation_id,input_sha256:sha(JSON.stringify(event.inquiry)),record_sha256:event.sourceHash,owner_customer_gid:A,source_revision:2,issued_at_ms:clock,nonce:command.nonce,inquiry:event.inquiry};
   const fields=['version','operation','state','shop','request_id','operation_id','input_sha256','record_sha256','owner_customer_gid','source_revision','issued_at_ms','nonce','inquiry'];
   return {...r,signature:createHmac('sha256',secret).update('jill_work_event_receipt_v1\n'+JSON.stringify(fields.map(k=>r[k]))).digest('hex')};
  }});
}
export function openBookingStore(path,{initialize=false}={}){
 const sqlite=new DatabaseSync(path);sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
 if(initialize){
  sqlite.exec('PRAGMA journal_mode=WAL');sqlite.exec(readFileSync('services/jill-order-desk/quote-proposals/0009_work_quote_agreements.sql','utf8'));
  sqlite.exec(`CREATE TABLE fixture_resources(id TEXT PRIMARY KEY, data TEXT NOT NULL);
   CREATE TABLE fixture_travel(id INTEGER PRIMARY KEY,data TEXT NOT NULL);
   CREATE TABLE fixture_bookings(id TEXT PRIMARY KEY,request_id TEXT UNIQUE,operation_id TEXT UNIQUE,data TEXT NOT NULL);
   CREATE TABLE fixture_receipts(id TEXT PRIMARY KEY,booking_id TEXT UNIQUE,data TEXT NOT NULL);`);
 }
 const db={prepare(text){return {bind(...values){return {first:async()=>text.includes('FROM jill_merchant_authority')?{shop:SHOP,environment:'WORK',app_client_id:APP,owner_staff_id:'123'}:
  text.includes('FROM jill_merchant_grants')?null:sqlite.prepare(text).get(...values)??null,
  run:async()=>({meta:{changes:Number(sqlite.prepare(text).run(...values).changes)}}),
  execute:()=>({meta:{changes:Number(sqlite.prepare(text).run(...values).changes)}})};}};},async batch(statements){const results=[];for(const s of statements)results.push(s.execute());return results;}};
 const get=(table,key)=>{const r=sqlite.prepare('SELECT data FROM '+table+' WHERE id=?').get(key);return r?JSON.parse(r.data):null;};
 const tx={db,readReceipt:async id=>get('fixture_receipts',id),readBooking:async id=>get('fixture_bookings',id),
  findRequestBooking:async request=>{const r=sqlite.prepare('SELECT data FROM fixture_bookings WHERE request_id=?').get(request);return r?JSON.parse(r.data):null;},
  readSnapshot:async()=>({complete:true,resources:sqlite.prepare('SELECT data FROM fixture_resources').all().map(x=>JSON.parse(x.data)),travel:sqlite.prepare('SELECT data FROM fixture_travel').all().map(x=>JSON.parse(x.data)),bookings:sqlite.prepare('SELECT data FROM fixture_bookings').all().map(x=>JSON.parse(x.data)),receipts:sqlite.prepare('SELECT data FROM fixture_receipts').all().map(x=>JSON.parse(x.data))}),
  insertBooking:async b=>sqlite.prepare('INSERT INTO fixture_bookings VALUES (?,?,?,?)').run(b.booking_id,b.command.request_id,b.operation_id,JSON.stringify(b)),
  insertReceipt:async r=>{if(store.failReceipt){store.failReceipt=false;throw Error('synthetic receipt write failure');}sqlite.prepare('INSERT INTO fixture_receipts VALUES (?,?,?)').run(r.operation_id,r.booking_id,JSON.stringify(r));},
 };
 const store={sqlite,db,tx,failReceipt:false,loseCommitAck:false,async transaction(fn){
  sqlite.exec('BEGIN IMMEDIATE');let committed=false;
  try{const result=await fn(tx);sqlite.exec('COMMIT');committed=true;if(store.loseCommitAck){store.loseCommitAck=false;throw Error('synthetic lost commit ACK');}return result;}
  catch(error){if(!committed)sqlite.exec('ROLLBACK');throw error;}
 }};return store;
}
export async function seedAgreement(store,event,{clock=NOW,proof}={}){
 const source=workEventQuoteSource(proof??await proofFor(event,clock),{nowMs:clock}).source,t=priceFixture.terms;
 const calculation={shop:SHOP,customer_gid:A,currency:'USD',calculated_at_ms:clock,input_sha256:t.calculation_input_sha256,address_sha256:t.address_sha256,address:t.address,shipping_title:t.shipping_title,fulfillment:t.fulfillment,lines:t.lines,shipping_cents:t.totals.shipping_cents,tax_cents:t.totals.tax_cents,discount_cents:t.totals.discount_cents,total_cents:t.totals.total_cents,reward:t.reward};
 const frozen=freezeWorkQuote({submissionId:event.inquiry.request_id,revision:1,source,calculation,expiresAtMs:clock+3600000,nowMs:clock,staffId:'123'});
 await store.transaction(async()=>{
  await publishWorkQuote({db:store.db,frozen,operationId:event.inquiry.operation_id,expectedRevision:0,readAuthorizedSource:async()=>source,now:()=>clock});
  await recordWorkQuoteDecision({db:store.db,submissionId:event.inquiry.request_id,operationId:event.acceptanceOperationId,revision:1,hash:frozen.hash,decision:'accept',identity:{shop:SHOP,customerGid:A},readOwnedSource:async()=>source,nowMs:clock});
 });return frozen;
}
export const authorize=async()=>({allowed:true,staffId:'123'});
// Deliberately synthetic opaque future-policy proof, NOT a chosen paid/deposit rule.
export const gate=async({command})=>({state:'verified',receipt_sha256:sha('synthetic policy fixture '+command.agreement_hash),request_id:command.request_id,agreement_revision:command.agreement_revision,agreement_hash:command.agreement_hash,staff_id:command.staff_id});
export async function optionsFor(store,event,extra={}){return {storage:store,authorize,verifyConfirmationGate:gate,eventProof:extra.eventProof??await proofFor(event,extra.now?extra.now():NOW),agreementRevision:1,acceptanceOperationId:event.acceptanceOperationId,bookingId:'jill:booking:'+uuid(10000+Number(event.inquiry.operation_id.slice(-12))),operationId:uuid(20000+Number(event.inquiry.operation_id.slice(-12))),venueId:'venue:a',setupMs:0,teardownMs:0,needs:[{resource_id:'crew:one',quantity:1},{resource_id:'venue:a',quantity:1}],now:()=>NOW,...extra};}
