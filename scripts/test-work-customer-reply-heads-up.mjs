import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {previewWorkReplyHeadsUps,workReplyDeliveryState} from '../backend/work-customer-reply-heads-up.mjs';
import {routeFromEntry,conversationFromEntry} from '../extensions/jill-account-dashboard/src/hub/routes.mjs';

const shop='jill-work.myshopify.com',gid='gid://shopify/Customer/111';
const uuid='11111111-2222-4333-8444-555555555555';
const orderId='jill:'+uuid,orderOp='jill:hq:message:'+uuid;
const ticketId='jill:contact:'+uuid,contactOp='jill:work:contact:msg:'+uuid;
const note='PRIVATE reply text';
const order={shop,ownership:{submission_id:orderId,owner_customer_gid:gid},
  event:{submission_id:orderId,event_id:orderOp,revision:3,public_note:note,
    actor:'shopify:WORK:staff:123',source:'merchant',internal_note:''},
  thread:{submission_id:orderId,timeline_version:2,timeline:[{revision:3,kind:'merchant_message',
    author:'jill',public_reply:true,note}]}};
const contact={shop,ownership:{ticket_id:ticketId,owner_customer_gid:gid},
  event:{shop,ticket_id:ticketId,sequence:1,actor_staff_id:'123',operation_id:contactOp,body_text:note},
  thread:{ticket_id:ticketId,messages:[{sequence:1,author:'jill',text:note}]}};
const page={shop,handle:'jill-account-dashboard',signInVerified:true,
  pinnedOrigin:'https://account.example.invalid',url:'https://account.example.invalid/registered-hub'};
const account={shop,ownerGid:gid,suppressed:false,
  email:{address:'qa@example.invalid',verified:true,eligible:true,suppressed:false},
  sms:{number:'+12025550123',verified:true,eligible:true,suppressed:false,replyAlertsOptIn:true}};
const preview=(accounts=[account],replies=[order],extras={})=>
  previewWorkReplyHeadsUps({accounts,replies,page,outbox:[],...extras});
assert.deepEqual(previewWorkReplyHeadsUps(),[]);
assert.deepEqual(preview([account],[order],{outbox:null}),[],'An unavailable outbox cannot certify a fresh operation');
const [email,contactEmail]=preview([account],[order,order,contact,contact]);
assert.equal(email.channel,'email');assert.equal(contactEmail.channel,'email');
for(const [plan,route,id] of [[email,'messages',orderId],[contactEmail,'contact-requests',ticketId]]){
  const entry={url:plan.body.split(' ').at(-1)};
  assert.equal(routeFromEntry(entry),route);
  assert.equal(conversationFromEntry(entry),id);
  assert.doesNotMatch(plan.subject+' '+plan.body,/PRIVATE|@|staff:|Customer\/|h.q:message/i);
  assert.deepEqual(Object.keys(plan).sort(),['body','channel','delivery_verified','operation_id','recipient','state','subject']);
  assert.equal(plan.delivery_verified,false);
}
assert.equal(conversationFromEntry({url:page.url+'/messages'}),null);
assert.equal(conversationFromEntry({url:page.url+'/messages?conversation=bad'}),'');
assert.equal(conversationFromEntry({url:page.url+'/messages?conversation='+orderId+'&conversation='+orderId}),'');
const preferred={...account,preference:{channel:'sms',verified:true}};
assert.equal(preview([preferred])[0].channel,'sms');
assert.equal(preview([{...preferred,preference:{channel:'sms',verified:false}}])[0].channel,'email');
assert.equal(preview([{...account,email:null}])[0].channel,'sms');
assert.equal(preview([{...preferred,sms:{...account.sms,replyAlertsOptIn:false}}])[0].channel,'email');
for(const accounts of [[],[account,account],[{...account,ownerGid:'gid://shopify/Customer/222'}],
  [{...account,suppressed:true}],[{...account,suppressed:undefined}],
  [{...account,preference:{channel:'in_app',verified:true}}],
  [{...account,email:{...account.email,suppressed:true},sms:{...account.sms,verified:false}}],
  [{...account,email:null,sms:{...account.sms,replyAlertsOptIn:false}}]]){
  assert.deepEqual(preview(accounts),[{operation_id:orderOp,state:'suppressed',delivery_verified:false}]);
}
for(const invalid of [null,{...page,signInVerified:false},{...page,url:'http://account.example.invalid/page'},
  {...page,url:'https://other.invalid/path'},{...page,url:page.url+'?token=PRIVATE'}]){
  assert.equal(preview([account],[order],{page:invalid})[0].state,'suppressed');
}
for(const event of [{...order.event,event_id:orderOp.replace('message','status')},
  {...order.event,internal_note:'PRIVATE STAFF'},{...order.event,actor:'customer'},{...order.event,revision:2},{...order.event,public_note:'different'}]){
  assert.deepEqual(preview([account],[{...order,event}]),[]);
}
assert.deepEqual(preview([account],[{...order,ownership:{}},{...contact,thread:order.thread},
  {...contact,event:{...contact.event,sequence:2}},{...order,thread:{...order.thread,timeline:[]}}]),[]);

assert.throws(()=>preview([account],[order,{...order,ownership:{...order.ownership,
  owner_customer_gid:'gid://shopify/Customer/222'}}]),/conflicting_reply_operation/);

// Rehearse the operation-key reservation under a single transaction. Only the
// disposable SQLite fake has a writer. Legacy Google queue uses the same ID.
const db=new DatabaseSync(':memory:');
try{
  db.exec('CREATE TABLE outbox (operation_id TEXT PRIMARY KEY, state TEXT NOT NULL)');
  const reconcile=(accounts,replies)=>{
    db.exec('BEGIN IMMEDIATE');
    try{
      const outbox=db.prepare('SELECT operation_id FROM outbox').all();
      const plans=preview(accounts,replies,{outbox});
      for(const plan of plans)db.prepare('INSERT INTO outbox VALUES (?,?)').run(plan.operation_id,plan.state);
      db.exec('COMMIT');
      return plans;
    }catch(error){db.exec('ROLLBACK');throw error;}
  };
  assert.equal(reconcile([account],[order,order]).length,1);
  assert.deepEqual(reconcile([preferred],[order]),[],'Lost acknowledgment or channel change cannot fork the operation');
  assert.equal(reconcile([],[contact])[0].state,'suppressed');
  assert.deepEqual(reconcile([account],[contact]),[],'A later opt-in cannot revive a suppressed historical reply');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n,2);
  db.exec('DELETE FROM outbox');
  const [a]=preview([account],[order]),[b]=preview([preferred],[order]);
  const reserve=db.prepare('INSERT INTO outbox VALUES (?,?) ON CONFLICT(operation_id) DO NOTHING');
  const wins=[a,b].map(p=>reserve.run(p.operation_id,p.state).changes);
  assert.deepEqual(wins,[1,0],'Two stale snapshots compete on the canonical operation, across channels');
}finally{db.close();}
assert.deepEqual(preview([account],[order],{outbox:[{operation_id:orderOp,state:'QUEUED'}]}),[]);
const row={...email,shop,state:'submitted',provider_message_id:'synthetic-provider-1'};
const receipt={shop,channel:'email',operation_id:orderOp,provider_message_id:row.provider_message_id,authenticated:true};
assert.equal(workReplyDeliveryState({...row,state:'preview'},{...receipt,status:'delivered'}),'unconfirmed');
for(const status of ['accepted','delivered','failed'])assert.equal(workReplyDeliveryState(row,{...receipt,status}),status);
for(const bad of [null,{...receipt,status:'queued'},{...receipt,authenticated:false,status:'delivered'},
  {...receipt,provider_message_id:'other',status:'delivered'},{...receipt,channel:'sms',status:'delivered'}]){
  assert.equal(workReplyDeliveryState(row,bad),'unconfirmed');
}
console.log('PASS offline customer reply rehearsals: committed order/contact, minimal sign-in links, verified routing, suppression, retry reservation and correlated provider receipts.');
