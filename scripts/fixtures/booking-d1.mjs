// Actual source adapter against D1-shaped clients. SQLite shim is fixture-only;
// a separate native local workerd pass exercises D1 itself.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHmac} from 'node:crypto';
import {WORK_BOOKING_D1_SQL} from '../../services/jill-order-desk/work-event-booking-d1-schema.mjs';
import {agreementHash} from '../../services/jill-order-desk/work-quote-agreement.mjs';
import {VENUES} from './event-booking.mjs';
const SHOP='jill-work.myshopify.com',secret='synthetic-fact-verifier-not-a-production-source';
const sealed=new Map();
function seal(row){const fields=['shop','kind','fact_id','source_id','source_revision','verified_at_ms','valid_from_ms','expires_at_ms','payload_sha256'];return createHmac('sha256',secret).update(JSON.stringify(fields.map(k=>row[k]))).digest('hex');}
// Fixtures explicitly attest these facts; production has no approved verifier.
export function verifyFact(row){return sealed.get(row.kind+':'+row.fact_id)===seal(row)?{...row,state:'verified'}:{state:'unavailable'};}
export async function install(db){
 for(const file of ['services/jill-order-desk/migrations/0001_staff_authority.sql','services/jill-order-desk/quote-proposals/0009_work_quote_agreements.sql']){
  const text=readFileSync(file,'utf8').split('\n').filter(x=>!x.trim().startsWith('--')).join('\n');for(const sql of text.split(';').filter(x=>x.trim()))await db.prepare(sql).run();
 }
 for(const sql of WORK_BOOKING_D1_SQL)await db.prepare(sql).run();
}
export async function putFact(db,data,{kind=data.kind,id=data.resource_id,clock=Date.now(),source='fixture:protected',expires=clock+3600000}={}){
 const row={shop:SHOP,kind,fact_id:id,source_id:source,source_revision:'1',verified_at_ms:clock-1,valid_from_ms:clock-1,expires_at_ms:expires,payload_sha256:agreementHash(data),data_json:JSON.stringify(data)};
 sealed.set(kind+':'+id,seal(row));
 await db.prepare('INSERT INTO jill_work_booking_facts VALUES (?,?,?,?,?,?,?,?,?,?)').bind(...Object.values(row)).run();return row;
}
export async function seedFacts(db,clock=Date.now()){
 const start=Date.parse('2027-02-20T10:00:00Z'),end=Date.parse('2027-02-21T03:00:00Z');
 for(const [id,kind,capacity,v] of [['crew:one','crew',1],['crew:two','crew',1],['venue:a','venue',5,'a'],['venue:b','venue',5,'b'],['equipment:pool','equipment',2]]){
  const venue=v?'venue:'+v:'venue:a';await putFact(db,{resource_id:id,kind,capacity,windows:[{start_ms:start,end_ms:end,origin_venue_id:venue,destination_venue_id:venue}],unavailable:[],...(v?{venue_sha256:agreementHash(VENUES[v])}:{})},{clock});
 }
}
export function sqliteD1(file){
 const sql=new DatabaseSync(file);sql.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL');
 const state={sql,batches:0,loseAck:false,failReceipt:false,beforeBatch:null};
 const client={prepare(query){
  function bound(values=[]){return {query,values,bind:(...v)=>bound(v),
   first:async()=>sql.prepare(query).get(...values)??null,
   all:async()=>({success:true,results:sql.prepare(query).all(...values),meta:{changes:0}}),
   run:async()=>{const before=sql.prepare('SELECT total_changes() n').get().n;sql.prepare(query).run(...values);return {success:true,meta:{changes:sql.prepare('SELECT total_changes() n').get().n-before}};},
  };}return bound();
 },withSession(value){if(value!=='first-primary')throw Error('not primary');return client;},
 async batch(statements){
  if(state.beforeBatch)await state.beforeBatch();state.batches++;sql.exec('BEGIN IMMEDIATE');let committed=false;
  try{const result=[];for(let i=0;i<statements.length;i++){if(state.failReceipt&&i===2){state.failReceipt=false;throw Error('synthetic receipt failure');}result.push(await statements[i].run());}
   sql.exec('COMMIT');committed=true;if(state.loseAck){state.loseAck=false;throw Error('synthetic response lost after commit');}return result;
  }catch(error){if(!committed)sql.exec('ROLLBACK');throw error;}
 }};return {...state,client,state};
}
// Independent workers reconstruct their own verifier from fixed fixture rows.
export async function trustFixtureFacts(db){const r=await db.prepare('SELECT * FROM jill_work_booking_facts').all();for(const row of r.results)sealed.set(row.kind+':'+row.fact_id,seal(row));}
