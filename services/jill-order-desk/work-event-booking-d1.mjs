// SOURCE ONLY. Existing bound WORK D1 client, no credentials/endpoint/default
// binding. An optimistic callback is serializable only after its batch guard.
import {randomUUID} from 'node:crypto';
import {agreementHash} from './work-quote-agreement.mjs';
import {WORK_BOOKING_DEPENDENCIES,WORK_BOOKING_D1_MANIFEST} from './work-event-booking-d1-schema.mjs';
const SHOP='jill-work.myshopify.com',fail=()=>{throw Error('booking_storage_unavailable');};
const manifest=JSON.stringify(WORK_BOOKING_D1_MANIFEST),readTables=new Set(WORK_BOOKING_DEPENDENCIES);
const protectedNames=[...new Set([...WORK_BOOKING_DEPENDENCIES,...WORK_BOOKING_D1_MANIFEST.filter(x=>x.type==='table').map(x=>x.name)])].map(x=>"'"+x+"'").join(',');
const schemaMismatch=`EXISTS (SELECT 1 FROM json_each(?) e LEFT JOIN sqlite_master m ON m.type=json_extract(e.value,'$.type') AND m.name=json_extract(e.value,'$.name') WHERE m.sql IS NULL OR rtrim(trim(m.sql),';')!=json_extract(e.value,'$.sql')) OR EXISTS (SELECT 1 FROM sqlite_master m WHERE m.type='trigger' AND m.tbl_name IN (${protectedNames}) AND m.name NOT IN (SELECT json_extract(e.value,'$.name') FROM json_each(?) e WHERE json_extract(e.value,'$.type')='trigger'))`;
const parse=row=>row?JSON.parse(row.record_json):null;
export function createWorkBookingD1Storage({enabled=false,db,verifyFact,now=Date.now,maxAttempts=3}={}){
 if(!Number.isSafeInteger(maxAttempts)||maxAttempts<1||maxAttempts>3)fail();
 const primary=()=>{if(enabled!==true||typeof db?.withSession!=='function')fail();return db.withSession('first-primary');};
 const epoch=async session=>{const r=await session.prepare('SELECT version FROM jill_work_booking_epoch WHERE shop=?').bind(SHOP).first();if(!Number.isSafeInteger(r?.version)||r.version<0)fail();return r.version;};
 async function schema(session){const r=await session.prepare(`SELECT ${schemaMismatch} AS invalid`).bind(manifest,manifest).first();if(r?.invalid!==0)fail();}
 async function all(session,sql,params=[]){const r=await session.prepare(sql).bind(...params).all();if(r?.success!==true||!Array.isArray(r.results))fail();return r.results;}
 return Object.freeze({async transaction(callback,{validUntilMs=Infinity}={}){
  if(enabled!==true||typeof callback!=='function')fail();
  for(let attempt=0;attempt<maxAttempts;attempt++){
   const session=primary();await schema(session);const version=await epoch(session);
   let deadline=validUntilMs,stagedBooking=null,stagedReceipt=null;
   const observe=row=>{if(Number.isSafeInteger(row?.expires_at_ms))deadline=Math.min(deadline,row.expires_at_ms);return row;};
   const readDb={prepare(sql){
    if(typeof sql!=='string'||!/^\s*SELECT\b/i.test(sql)||sql.includes(';'))fail();
    const tables=[...sql.matchAll(/\b(?:FROM|JOIN)\s+([a-z_][a-z0-9_]*)/gi)].map(m=>m[1]);
    if(!tables.length||tables.some(t=>!readTables.has(t)))fail();
    return {bind(...params){return {first:async()=>observe(await session.prepare(sql).bind(...params).first())};}};
   }};
   const readBooking=async id=>stagedBooking?.booking_id===id?stagedBooking:parse(await session.prepare('SELECT record_json FROM jill_work_event_bookings WHERE shop=? AND booking_id=?').bind(SHOP,id).first());
   const readReceipt=async id=>stagedReceipt?.operation_id===id?stagedReceipt:parse(await session.prepare('SELECT record_json FROM jill_work_event_booking_receipts WHERE shop=? AND operation_id=?').bind(SHOP,id).first());
   const tx={db:readDb,readBooking,readReceipt,
    findRequestBooking:async id=>stagedBooking?.command.request_id===id?stagedBooking:parse(await session.prepare('SELECT record_json FROM jill_work_event_bookings WHERE shop=? AND request_id=?').bind(SHOP,id).first()),
    readSnapshot:async()=>{
     const facts=await all(session,'SELECT * FROM jill_work_booking_facts WHERE shop=? ORDER BY kind,fact_id LIMIT 11002',[SHOP]);
     const bookings=(await all(session,'SELECT record_json FROM jill_work_event_bookings WHERE shop=? LIMIT 1001',[SHOP])).map(parse);
     const receipts=(await all(session,'SELECT record_json FROM jill_work_event_booking_receipts WHERE shop=? LIMIT 1001',[SHOP])).map(parse);
     const resources=[],travel=[];let complete=typeof verifyFact==='function'&&facts.length>0&&facts.length<=11000&&bookings.length<=1000&&receipts.length<=1000;
     for(const row of facts){
      const data=JSON.parse(row.data_json),clock=now();
      const valid=Number.isSafeInteger(row.verified_at_ms)&&row.verified_at_ms<=clock&&Number.isSafeInteger(row.valid_from_ms)&&row.valid_from_ms<=clock&&Number.isSafeInteger(row.expires_at_ms)&&row.expires_at_ms>clock&&row.payload_sha256===agreementHash(data)&&typeof row.source_id==='string'&&row.source_id.length>0&&typeof row.source_revision==='string'&&row.source_revision.length>0;
      let proof;try{if(valid&&typeof verifyFact==='function')proof=await verifyFact(Object.freeze({...row,data}));}catch{}
      if(!valid||proof?.state!=='verified'||proof.source_id!==row.source_id||proof.source_revision!==row.source_revision||proof.payload_sha256!==row.payload_sha256||proof.shop!==SHOP||proof.kind!==row.kind||proof.fact_id!==row.fact_id||proof.verified_at_ms!==row.verified_at_ms||proof.valid_from_ms!==row.valid_from_ms||proof.expires_at_ms!==row.expires_at_ms){complete=false;continue;}
      deadline=Math.min(deadline,row.expires_at_ms);
      if(row.kind==='travel')travel.push(data);else if(data.kind===row.kind&&data.resource_id===row.fact_id)resources.push(data);else complete=false;
     }
     return {complete,resources,travel,bookings,receipts};
    },
    insertBooking:async b=>{if(stagedBooking)fail();stagedBooking=structuredClone(b);},
    insertReceipt:async r=>{if(stagedReceipt)fail();stagedReceipt=structuredClone(r);},
   };
   const result=await callback(tx);
   if(!stagedBooking&&!stagedReceipt){
    const end=primary();await schema(end);if(await epoch(end)!==version)continue;if(deadline<=now())fail();return result;
   }
   const b=stagedBooking,r=stagedReceipt;
   if(!b||!r||b.state!=='confirmed'||r.state!=='confirmed'||b.booking_id!==r.booking_id||b.operation_id!==r.operation_id||
     b.command?.shop!==SHOP||b.command.booking_id!==b.booking_id||b.command.operation_id!==b.operation_id||b.input_sha256!==agreementHash(b.command)||
     b.input_sha256!==r.input_sha256||!/^([a-f0-9]{64})$/.test(b.gate_receipt_sha256)||b.gate_receipt_sha256!==r.gate_receipt_sha256||!Number.isSafeInteger(deadline)||deadline<=now())fail();
   const token=randomUUID(),batch=[
    session.prepare(`INSERT INTO jill_work_booking_commit_guards(shop,token,valid) SELECT ?,?,CASE WHEN (SELECT version FROM jill_work_booking_epoch WHERE shop=?)=? AND ?>=(CAST(strftime('%s','now') AS INTEGER)+1)*1000 AND NOT (${schemaMismatch}) THEN 1 ELSE 0 END`).bind(SHOP,token,SHOP,version,deadline,manifest,manifest),
    session.prepare('INSERT INTO jill_work_event_bookings SELECT ?,?,?,?,?,?,? FROM jill_work_booking_commit_guards WHERE token=? AND valid=1').bind(SHOP,b.booking_id,b.command.request_id,b.operation_id,b.input_sha256,b.gate_receipt_sha256,JSON.stringify(b),token),
    session.prepare('INSERT INTO jill_work_event_booking_receipts SELECT ?,?,?,?,?,? FROM jill_work_booking_commit_guards WHERE token=? AND valid=1').bind(SHOP,r.operation_id,r.booking_id,r.input_sha256,r.gate_receipt_sha256,JSON.stringify(r),token),
    session.prepare('DELETE FROM jill_work_booking_commit_guards WHERE token=?').bind(token),
   ];
   let committed;
   try{committed=await session.batch(batch);}
   catch(error){
    // Only the named first-statement guard proves the whole attempt aborted.
    // Unknown errors/response loss never auto-replay a possibly committed write.
    if(String(error?.message).includes('jill_booking_snapshot_guard')){
     const current=primary();await schema(current);if(await epoch(current)!==version&&now()<deadline)continue;
    }
    fail();
   }
   // Native D1 counts the booking/receipt epoch-trigger writes as changes.
   if(!Array.isArray(committed)||committed.length!==4||committed.some((x,i)=>x?.success!==true||x.meta?.changes!==[1,2,2,1][i]))fail();
   const confirmed=primary();await schema(confirmed);
   const stored=parse(await confirmed.prepare('SELECT record_json FROM jill_work_event_bookings WHERE shop=? AND booking_id=?').bind(SHOP,b.booking_id).first());
   const receipt=parse(await confirmed.prepare('SELECT record_json FROM jill_work_event_booking_receipts WHERE shop=? AND operation_id=?').bind(SHOP,r.operation_id).first());
   if(agreementHash(stored)!==agreementHash(b)||agreementHash(receipt)!==agreementHash(r))fail();
   return result;
  }
  fail();
 }});
}
