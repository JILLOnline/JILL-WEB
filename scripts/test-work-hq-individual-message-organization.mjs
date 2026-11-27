import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleWorkArchiveWrite,readWorkRequestManagementState}
  from '../services/jill-order-desk/work-request-archive-store.mjs';
import {projectWorkMessageOrganizationSource}
  from '../services/jill-order-desk/work-request-thread.mjs';
import {projectWorkContactMessageOrganizationSource,readWorkContactTicketDetail}
  from '../services/jill-order-desk/work-contact-ticket-detail.mjs';
import {hashWorkContactTicketRecord} from '../backend/work-contact-ticket-seal.mjs';

const sqlite=new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL(
  '../services/jill-order-desk/archive-proposals/0016_work_message_archive.sql',import.meta.url),'utf8'));
const shop='jill-work.myshopify.com';
const id='jill:fixture:message-conversation';
const second='jill:fixture:other-conversation';
const authority={shop,environment:'WORK',app_client_id:'f8e1ebdbae84490dc8ea5b133637e6c0',
  owner_staff_id:'123',policy_version:1};
const authenticate={admin:async()=>({session:{
  shop,isOnline:true,expires:new Date(Date.now()+600000),onlineAccessInfo:{
    associated_user:{id:123,account_owner:true},associated_user_scope:'read_orders,write_orders',
  },
}})};
const db={
  prepare(sql){return {bind(...values){return {
    first:async()=>sql.includes('jill_merchant_authority')?authority:
      sql.includes('jill_merchant_grants')?null:sqlite.prepare(sql).get(...values)??null,
    all:async()=>({success:true,results:sqlite.prepare(sql).all(...values)}),
    run:()=>sqlite.prepare(sql).run(...values),
  };}};},
  batch:async statements=>{
    sqlite.exec('BEGIN');
    try{for(const statement of statements)statement.run();sqlite.exec('COMMIT');}
    catch(error){sqlite.exec('ROLLBACK');throw error;}
  },
};
const at='2026-11-27T00:00:00Z';
const thread={submission_id:id,timeline_version:2,revision:5,updated_at:at,status:'received',
  timeline:[
    {kind:'status',author:'system',revision:1,occurred_at:at,note:'received'},
    {kind:'merchant_message',author:'jill',revision:2,occurred_at:at,note:'Original merchant text'},
    {kind:'customer_reply',author:'customer',revision:5,occurred_at:at,note:'Original customer text'},
  ]};
const untouched=JSON.stringify(thread);
const key=revision=>id+':'+revision;
const source=projectWorkMessageOrganizationSource(thread);
assert.deepEqual([...source],[[key(2),5],[key(5),5]]);
let next=1;
const operation=(revision,action,management_revision=0)=>({
  submission_id:key(revision),source_revision:5,action,management_revision,
  operation_id:'jill:work:message-archive:'+action+':12345678-aaaa-4bbb-8ccc-'+String(next++).padStart(12,'0'),
});
const invoke=async(operations,options={})=>{
  const response=await handleWorkArchiveWrite({
    request:new Request('https://work.example/app/requests/thread?submission_id='+encodeURIComponent(id),{
      method:'POST',headers:{origin:'https://work.example','content-type':'application/json'},
      body:JSON.stringify({operations}),
    }),
    authenticate,db,enabled:true,messageParent:id,readMessageSources:async()=>source,...options,
  });
  return [response.status,await response.json()];
};
const read=async()=>new Map((await readWorkRequestManagementState({
  db,message:true,submissionIds:[key(2),key(5)],
})).map(row=>[row.submission_id,row]));

assert.equal((await invoke([operation(2,'remove')],{enabled:false}))[0],503);
assert.equal((await invoke([operation(2,'remove')],{messageParent:second}))[0],400);
assert.equal((await invoke([operation(1,'remove')]))[1].results[0].outcome,'source_changed');
const exactMove=operation(2,'move_follow_up');
assert.equal((await invoke([exactMove,operation(5,'move_follow_up')]))[1].committed_count,2);
assert.equal((await read()).get(key(2)).folder,'follow_up');
assert.equal((await invoke([operation(2,'remove',0)]))[1].results[0].outcome,'stale');
assert.equal((await invoke([operation(2,'remove',1)]))[0],200);
assert.equal((await invoke([operation(2,'trash',2),operation(5,'trash',1)]))[1].committed_count,2);
assert.equal((await read()).get(key(2)).is_trashed,true);
assert.equal((await invoke([operation(2,'restore_trash',3)]))[0],200);
assert.deepEqual((await read()).get(key(2)),{
  submission_id:key(2),folder:'follow_up',management_revision:4,is_removed:true,is_trashed:false,
});
assert.equal((await invoke([operation(2,'restore',4)]))[0],200);
assert.equal((await read()).get(key(2)).is_removed,false);
assert.equal((await read()).get(key(2)).folder,'follow_up');
const replay=await invoke([exactMove],{readMessageSources:async()=>{throw Error('unavailable');}});
assert.equal(replay[1].results[0].outcome,'already_committed');
assert.equal(replay[1].results[0].receipt.committed_management_revision,1);
assert.equal(replay[1].results[0].current_state.management_revision,5);
assert.equal(JSON.stringify(thread),untouched);
assert.equal(sqlite.prepare("SELECT count(*) AS count FROM sqlite_master WHERE type='table'").get().count,2);
console.log('PASS individual Messages: authenticated exact thread scope, bulk Move and Trash, Archive and Restore, stale and status-event rejection, exact receipt recovery, and unchanged source history.');

for(const path of ['migrations/0004_work_contact_tickets_source_only.sql',
  'migrations/0005_work_contact_customer_replies_source_only.sql',
  'archive-proposals/0019_work_contact_message_archive.sql'])
  sqlite.exec(readFileSync(new URL('../services/jill-order-desk/'+path,import.meta.url),'utf8'));
const ticketId='jill:contact:11111111-2222-4333-8444-555555555555';
const owner='gid://shopify/Customer/111';
const contactJson=JSON.stringify({ticket_id:ticketId,reason:'existing',reviewed:true,
  name:'Test contact',email:'test@example.invalid',phone:'',preferred_contact:'Email',message:'Contact source',
  details:{order_number:'',product_name:'',business_name:'',business_link:'',website_area:'',
    device:'',reference_images:''}});
const now=1792860012345;
sqlite.prepare('INSERT INTO jill_work_contact_tickets '+
  '(shop,ticket_id,source,body_sha256,claim_sha256,contact_json,created_at_ms,updated_at_ms,owner_customer_gid) '+
  'VALUES (?,?,?,?,?,?,?,?,?)')
  .run(shop,ticketId,'shopify_contact_bridge',hashWorkContactTicketRecord(contactJson,owner),
    'b'.repeat(64),contactJson,now,now,owner);
sqlite.prepare('INSERT INTO jill_work_contact_messages VALUES (?,?,?,?,?,?,?,?)')
  .run(shop,ticketId,1,'jill:work:contact:msg:12345678-aaaa-4bbb-8ccc-123456789001','123',
    'Original merchant text','a'.repeat(64),now);
sqlite.prepare('INSERT INTO jill_work_contact_customer_replies VALUES (?,?,?,?,?,?,?,?)')
  .run(shop,ticketId,1,'jill:customer:contact:reply:12345678-aaaa-4bbb-8ccc-123456789002',owner,
    'Original customer text','a'.repeat(64),now);
const loadContact=async()=>await (await readWorkContactTicketDetail({
  request:new Request('https://work.example/app/messages/contact/'+encodeURIComponent(ticketId)),
  ticketId,enabled:true,authenticate,db,requireMessagingEligibility:true,
  messageControlsEnabled:true,customerRepliesEnabled:true,
})).json();
const contactSource=async()=>projectWorkContactMessageOrganizationSource(await loadContact());
const originalContact=await loadContact();
const contactKey=author=>ticketId+':'+author+':1';
assert.deepEqual([...await contactSource()],[[contactKey('jill'),1],[contactKey('customer'),1]]);
const contactOp=(author,action,management_revision=0)=>({
  submission_id:contactKey(author),source_revision:1,action,management_revision,
  operation_id:'jill:work:contact-message-archive:'+action+':12345678-aaaa-4bbb-8ccc-'+String(next++).padStart(12,'0'),
});
const onContact=(operations,options={})=>invoke(operations,{
  contactMessage:true,messageParent:ticketId,readMessageSources:contactSource,...options,
});
assert.equal((await onContact([contactOp('customer','remove')],{messageParent:second}))[0],400);
const originalArchive=contactOp('jill','remove');
assert.equal((await onContact([originalArchive,contactOp('customer','remove')]))[1].committed_count,2);
assert.equal((await onContact([contactOp('customer','trash',1)]))[0],200);
assert.equal((await onContact([contactOp('customer','restore_trash',2)]))[0],200);
assert.equal((await onContact([contactOp('jill','restore',1)]))[0],200);
const contactStates=await readWorkRequestManagementState({
  db,contactMessage:true,submissionIds:[contactKey('jill'),contactKey('customer')],
});
assert.deepEqual(contactStates.map(row=>[row.submission_id,row.is_removed,row.is_trashed]),[
  [contactKey('customer'),true,false],[contactKey('jill'),false,false],
]);
assert.equal((await onContact([originalArchive]))[1].results[0].outcome,'already_committed');
assert.deepEqual(await loadContact(),originalContact);
const oldContactSource=await contactSource();
const staleContactOp=contactOp('jill','move_follow_up',2);
const staleContact=await onContact([staleContactOp],{readMessageSources:async()=>{
  sqlite.prepare("UPDATE jill_work_contact_tickets SET state='reviewing',revision=2,"+
    "updated_at_ms=updated_at_ms+1,status_actor_staff_id='123',last_status_operation_id=? "+
    "WHERE shop=? AND ticket_id=?")
    .run('jill:work:contact:status:12345678-aaaa-4bbb-8ccc-123456789003',shop,ticketId);
  return oldContactSource;
}});
assert.equal(staleContact[1].results[0].outcome,'source_changed');
assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM jill_work_contact_message_archive_operations WHERE operation_id=?')
  .get(staleContactOp.operation_id).count,0);
console.log('PASS Contact Messages: real migrations and canonical ticket reader, separate author sequences, bulk Archive, Trash/Restore, receipts, and unchanged public history.');
