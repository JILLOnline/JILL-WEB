import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleWorkArchiveWrite,readWorkRequestManagementState}
  from '../services/jill-order-desk/work-request-archive-store.mjs';
import {projectWorkMessageOrganizationSource}
  from '../services/jill-order-desk/work-request-thread.mjs';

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
