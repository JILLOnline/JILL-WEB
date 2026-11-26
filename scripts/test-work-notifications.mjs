import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {JILL_WORK_MERCHANT_CLIENT_ID,JILL_WORK_MERCHANT_SHOP}
  from '../backend/jill-merchant-auth.mjs';
import {handleWorkNotifications,workNotificationEvents}
  from '../services/jill-order-desk/work-notifications.mjs';

const sql=new DatabaseSync(':memory:');
for(const file of ['migrations/0001_staff_authority.sql','notification-proposals/0011_work_notification_reads.sql'])
  sql.exec(readFileSync(new URL('../services/jill-order-desk/'+file,import.meta.url),'utf8'));
const db={prepare(statement){
  return {bind(...values){
    const query=sql.prepare(statement);
    return {first:async()=>query.get(...values),all:async()=>({results:query.all(...values)}),
      run:async()=>query.run(...values)};
  }};
}};
const shop=JILL_WORK_MERCHANT_SHOP;
const submitted='2026-11-26T00:00:00.000Z';
const replied='2026-11-26T01:00:00.000Z';
const id='jill:work:notification-test';
const source={version:1,operation:'custom_order.merchant.list.result',
  ok:true,complete:true,shop,notification_events_version:1,records:[{
    submission_id:id,revision:4,customer_status:'reviewing',internal_status:'new',
    submitted_at:submitted,updated_at:replied,date_needed:'2027-01-01',
    request_type:'event',item_count:0,fulfillment:'',
    customer_reply_events:[[2,submitted],[4,replied]],
    contact_email:'excluded@example.invalid',
  }]};
const keys=workNotificationEvents(source).map(event=>event.event_key);
assert.deepEqual(keys.map(key=>key.split(':').at(-1)),['4','2','1']);
assert.throws(()=>workNotificationEvents({...source,notification_events_version:undefined}));
assert.throws(()=>workNotificationEvents({...source,records:[{
  ...source.records[0],customer_reply_events:[[2,submitted],[2,replied]],
}]}));
sql.prepare('INSERT INTO jill_merchant_authority VALUES(?,?,?,?,?,?)')
  .run(shop,'WORK',JILL_WORK_MERCHANT_CLIENT_ID,'42',submitted,1);
let sourceReads=0;
async function request({staffId='42',keys,origin='https://hq.example.invalid',enabled=true}={}){
  const method=keys?'POST':'GET';
  const headers=keys?{'content-type':'application/json',origin}:undefined;
  const body=keys?JSON.stringify({keys}):undefined;
  const result=await handleWorkNotifications({
    request:new Request('https://hq.example.invalid/app/notifications',{method,headers,body}),
    enabled,db,authenticate:{admin:async()=>({session:{shop,isOnline:true,onlineAccessInfo:{
      associated_user:{id:staffId,account_owner:true},associated_user_scope:'',
    }}})},
    readSource:async()=>{sourceReads++;return source;},
  });
  return {status:result.status,...await result.json()};
}
assert.equal((await request({staffId:'77'})).status,403);
assert.equal((await request({enabled:false})).status,503);
assert.equal((await request({keys,origin:'https://other.example.invalid'})).status,403);
assert.equal(sourceReads,0);
const initial=await request();
assert.equal(initial.unread,3);
assert.equal(initial.unread_messages,2);
assert.doesNotMatch(JSON.stringify(initial),/excluded@example\.invalid/);
assert.equal((await request({keys:['request:does-not-exist:2']})).status,409);
assert.equal((await request({keys:[keys[1],keys[1]]})).unread_messages,1);
assert.equal((await request({keys:[keys[1]]})).unread_messages,1);
assert.equal((await request()).events.find(event=>event.event_key===keys[1]).read,true);
assert.equal((await request()).events.find(event=>event.event_key===keys[0]).read,false);
assert.equal(sql.prepare('SELECT count(*) AS n FROM jill_work_notification_reads').get().n,1);
sql.prepare('UPDATE jill_merchant_authority SET owner_staff_id=?').run('77');
assert.equal((await request({staffId:'77'})).unread,3);
console.log('PASS WORK notifications: signed source projection, Owner and origin checks, no PII, exact reads and retry dedupe in SQLite, per-owner isolation.');
