// Local-only authenticated management command test; never touches real D1.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readWorkContactTicketInbox} from '../services/jill-order-desk/work-contact-ticket-inbox.mjs';
import {readWorkRequestManagementState,handleWorkArchiveWrite,handleWorkRequestFolderWrite}
  from '../services/jill-order-desk/work-request-archive-store.mjs';
const shop='jill-work.myshopify.com';
const id='jill:12345678-aaaa-bbbb-cccc-123456789012';
const id2='jill:12345678-aaaa-bbbb-cccc-123456789013';
const authority={shop,environment:'WORK',app_client_id:'f8e1ebdbae84490dc8ea5b133637e6c0',owner_staff_id:'123',policy_version:1};
const session=(staffId=123,owner=true)=>({shop,isOnline:true,expires:new Date(Date.now()+600000),onlineAccessInfo:{associated_user:{id:staffId,account_owner:owner},associated_user_scope:'read_orders,write_orders'}});
const auth=(staffId=123,owner=true)=>({admin:async()=>({session:session(staffId,owner)})});
const record=submission_id=>({submission_id,revision:5,customer_status:'received',internal_status:'new',submitted_at:'2026-10-20T00:00:00Z',updated_at:'2026-10-20T00:00:00Z',date_needed:'',fulfillment:'pickup',item_count:1});
const source={version:1,operation:'custom_order.merchant.list.result',ok:true,shop,complete:true,records:[record(id),record(id2)]};
const sqlite=new DatabaseSync(':memory:');
const migrations=new URL('../services/jill-order-desk/archive-proposals/',import.meta.url);
const migrate=name=>sqlite.exec(readFileSync(new URL(name,migrations),'utf8'));
migrate('0010_work_request_soft_archive.sql');
const legacy='jill:legacy-request';
const legacyOperation='jill:work:archive:remove:12345678-aaaa-4bbb-8ccc-123456789099';
sqlite.prepare('INSERT INTO jill_work_request_archive VALUES (?,?,?,?,?,?,?)')
  .run(shop,legacy,1,5,legacyOperation,'123',1792480000000);
sqlite.prepare('INSERT INTO jill_work_request_archive_operations VALUES (?,?,?,?,?,?,?)')
  .run(shop,legacyOperation,legacy,'remove',5,'123',1792480000000);
migrate('0011_work_request_management_revision.sql');
migrate('0012_work_request_trash.sql');
migrate('0015_work_request_folders.sql');
assert.equal(sqlite.prepare('SELECT management_revision FROM jill_work_request_archive WHERE submission_id=?').get(legacy).management_revision,1);
assert.equal(sqlite.prepare('SELECT committed_management_revision FROM jill_work_request_archive_operations WHERE operation_id=?').get(legacyOperation).committed_management_revision,1);
let loseResponse=false;
const db={
  prepare(sql){return {bind(...args){return {
    first:async()=>{
      if(sql.includes('jill_merchant_authority'))return authority;
      if(sql.includes('jill_merchant_grants'))return null;
      return sqlite.prepare(sql).get(...args)??null;
    },
    all:async()=>({success:true,results:sqlite.prepare(sql).all(...args)}),
    run:()=>sqlite.prepare(sql).run(...args),
  };}};},
  batch:async statements=>{
    sqlite.exec('BEGIN');
    try{
      for(const statement of statements)statement.run();
      sqlite.exec('COMMIT');
    }catch(error){sqlite.exec('ROLLBACK');throw error;}
    if(loseResponse){loseResponse=false;throw Error('Lost acknowledgment');}
  },
};
const state=id=>sqlite.prepare('SELECT * FROM jill_work_request_archive WHERE submission_id=?').get(id);
const url='https://work.example/app/requests/archive';
const operation=(action,suffix)=>'jill:work:archive:'+action+':'+suffix;
const input=(submission_id,action,operation_id,management_revision=0)=>({submission_id,source_revision:5,management_revision,operation_id,action});
const request=body=>new Request(url,{method:'POST',headers:{origin:'https://work.example','content-type':'application/json'},body:JSON.stringify(body)});
let calls=0;
const invoke=(body,options={})=>handleWorkArchiveWrite({request:request(body),enabled:true,authenticate:auth(),db,readFreshList:async()=>{calls++;return source;},now:()=>1792480000000,...options});
const uuid1='12345678-aaaa-4bbb-8ccc-123456789012';
const uuid2='12345678-aaaa-4bbb-8ccc-123456789013';
const uuid3='12345678-aaaa-4bbb-8ccc-123456789014';

let response=await invoke({operations:[input(id,'remove',operation('remove',uuid1))]},{enabled:false});
assert.equal(response.status,503);assert.equal(calls,0);
response=await invoke({operations:[input(id,'remove',operation('remove',uuid1))]},{authenticate:auth(456,false)});
assert.equal(response.status,403);assert.equal(calls,0);

response=await invoke({operations:[input(id,'remove',operation('remove',uuid1))]});
assert.equal(response.status,200);
let body=await response.json();assert.equal(body.results[0].outcome,'committed');
assert.equal(body.results[0].receipt.expected_management_revision,0);
assert.equal(body.results[0].receipt.committed_management_revision,1);
assert.deepEqual((await readWorkRequestManagementState({db})).filter(row=>row.submission_id===id),[{submission_id:id,is_removed:true,is_trashed:false,folder:'inbox',management_revision:1}]);

response=await invoke({operations:[input(id,'restore',operation('restore',uuid2),1)]});
assert.equal(response.status,200);body=await response.json();
assert.equal(body.results[0].outcome,'committed');assert.equal(state(id).management_revision,2);
assert.equal(body.results[0].receipt.expected_management_revision,1);
assert.equal(body.results[0].receipt.committed_management_revision,2);
assert.deepEqual((await readWorkRequestManagementState({db})).find(row=>row.submission_id===id),
  {submission_id:id,is_removed:false,is_trashed:false,folder:'inbox',management_revision:2});

// The first operation remains exactly recoverable after the later restore.
response=await invoke({operations:[input(id,'remove',operation('remove',uuid1))]});
assert.equal(response.status,200);body=await response.json();
assert.equal(body.results[0].outcome,'already_committed');
assert.equal(body.results[0].receipt.committed_management_revision,1);
assert.equal(body.results[0].current_state.management_revision,2);

// A bulk request honestly reports one commit and one stale item.
response=await invoke({operations:[
  input(id2,'remove',operation('remove',uuid3)),
  input(id,'remove',operation('remove','12345678-aaaa-4bbb-8ccc-123456789015'),1),
]});
assert.equal(response.status,207);body=await response.json();
assert.equal(body.committed_count,1);assert.equal(body.total_count,2);
assert.deepEqual(body.results.map(row=>row.outcome),['committed','stale']);
assert.equal(state(id).is_removed,0);assert.equal(state(id2).is_removed,1);
const archiveAgain=input(id,'remove',operation('remove','12345678-aaaa-4bbb-8ccc-123456789016'),2);
loseResponse=true;
response=await invoke({operations:[archiveAgain]});
assert.equal((await response.json()).results[0].outcome,'unconfirmed');
assert.equal(state(id).management_revision,3);
assert.equal(state(id).is_removed,1);
const beforeRecovery=calls;
response=await invoke({operations:[archiveAgain]},{readFreshList:async()=>{
  calls++; return {...source,records:[{...record(id),revision:6}]};
}});
body=await response.json();
assert.equal(calls,beforeRecovery);
assert.equal(body.results[0].outcome,'already_committed');
assert.equal(body.results[0].operation_id,archiveAgain.operation_id);
assert.equal(body.results[0].receipt.committed_management_revision,3);
assert.equal(body.results[0].receipt.expected_management_revision,2);

sqlite.exec("CREATE TRIGGER fail_receipt BEFORE INSERT ON jill_work_request_archive_operations BEGIN SELECT RAISE(ABORT,'fixture fault'); END");
const failed=input(id,'restore',operation('restore','12345678-aaaa-4bbb-8ccc-123456789017'),3);
response=await invoke({operations:[failed]});
assert.equal((await response.json()).results[0].outcome,'unconfirmed');
assert.equal(state(id).management_revision,3);
assert.equal(state(id).is_removed,1);
assert.equal(sqlite.prepare('SELECT count(*) AS count FROM jill_work_request_archive_operations WHERE operation_id=?').get(failed.operation_id).count,0);
sqlite.exec('DROP TRIGGER fail_receipt');
const trash=input(id,'trash',operation('trash','12345678-aaaa-4bbb-8ccc-123456789018'),3);
const trash2=input(id2,'trash',operation('trash','12345678-aaaa-4bbb-8ccc-123456789019'),1);
response=await invoke({operations:[trash,trash2]});
assert.equal(response.status,200);
assert.equal(state(id).is_trashed,1);
assert.equal(state(id2).is_trashed,1);
assert.equal((await response.json()).results[0].receipt.action,'trash');
response=await invoke({operations:[input(id,'restore',
  operation('restore','12345678-aaaa-4bbb-8ccc-123456789021'),4)]});
assert.equal((await response.json()).results[0].outcome,'ineligible');
assert.equal(state(id).is_trashed,1);
response=await invoke({operations:[input(id,'restore_trash',
  operation('restore_trash','12345678-aaaa-4bbb-8ccc-123456789020'),4),
  input(id2,'restore_trash',operation('restore_trash','12345678-aaaa-4bbb-8ccc-123456789022'),2)]});
assert.equal(response.status,200);
assert.equal(state(id).is_trashed,0);
assert.equal(state(id2).is_trashed,0);
assert.equal(state(id).is_removed,1);
assert.equal(state(id).management_revision,5);
response=await invoke({operations:[trash]});
assert.equal((await response.json()).results[0].outcome,'already_committed');
console.log('SQLite: bulk Trash, Restore to prior Archive, and original Trash receipt replay passed.');
const seed=sqlite.prepare('INSERT INTO jill_work_request_archive '+
  '(shop,submission_id,is_removed,revision,last_operation_id,updated_by_staff_id,updated_at_ms) '+
  'VALUES (?,?,?,?,?,?,?)');
for(let n=0;n<55;n++)seed.run(shop,'jill:fixture:scoped:'+n,0,5,legacyOperation,'123',1792480000000);
const scoped=await readWorkRequestManagementState({db,submissionIds:[id,id2]});
assert.deepEqual(new Set(scoped.map(row=>row.submission_id)),new Set([id,id2]));
console.log('SQLite: Archive → Restore → Archive revisions 1 → 2 → 3; stale rejection, receipt rollback, lost acknowledgment recovery, and populated legacy migration passed.');
console.log('PASS HQ WORK: independent management CAS, durable per-item receipts, exact recovery, and honest bulk partial results.');

migrate('0013_work_conversation_archive.sql');
const threadInput=(id,action,uuid,revision=0)=>
  input(id,action,'jill:work:thread-archive:'+action+':'+uuid,revision);
const fileThread=threadInput(id,'remove',uuid1);
const fileSecond=threadInput(id2,'remove',uuid2);
response=await invoke({operations:[fileThread]});
assert.equal(response.status,400);
response=await invoke({operations:[input(id,'remove',operation('remove',uuid1))]},
  {conversation:true});
assert.equal(response.status,400);
response=await invoke({operations:[fileThread,fileSecond]},{conversation:true});
assert.equal(response.status,200);
body=await response.json();
assert.equal(body.committed_count,2);
assert.equal(state(id).management_revision,5);
assert.deepEqual(await readWorkRequestManagementState({
  db,conversation:true,submissionIds:[id2],
}),[{submission_id:id2,is_removed:true,is_trashed:false,folder:'inbox',management_revision:1}]);
response=await invoke({operations:[threadInput(id,'restore',uuid3,1)]},{conversation:true});
assert.equal(response.status,200);
response=await invoke({operations:[fileThread]},{conversation:true,readFreshList:async()=>{
  throw Error('Source unavailable');
}});
body=await response.json();
assert.equal(body.results[0].outcome,'already_committed');
assert.equal(body.results[0].receipt.committed_management_revision,1);
assert.equal(body.results[0].current_state.management_revision,2);
assert.equal(body.results[0].current_state.is_removed,0);
assert.equal(state(id).is_removed,1);
console.log('PASS HQ Messages: bulk conversation archive, individual restore, exact retry, scoped reads, and independent Request organization.');
const followUp=(target,suffix)=>input(target,'move_follow_up',
  operation('move_follow_up',suffix),state(target).management_revision);
const move=[followUp(id,'12345678-aaaa-4bbb-8ccc-123456789031'),
  followUp(id2,'12345678-aaaa-4bbb-8ccc-123456789032')];
response=await invoke({operations:move});
assert.equal(response.status,200);
assert.equal(state(id).folder,'follow_up');
assert.equal(state(id2).folder,'follow_up');
assert.equal(state(id).is_removed,1);
response=await invoke({operations:[input(id,'move_inbox',
  operation('move_inbox','12345678-aaaa-4bbb-8ccc-123456789033'),state(id).management_revision)]});
assert.equal(response.status,200);
assert.equal(state(id).folder,'inbox');
response=await invoke({operations:[move[0]]});
body=await response.json();
assert.equal(body.results[0].outcome,'already_committed');
assert.equal(body.results[0].receipt.action,'move_follow_up');
assert.equal(body.results[0].current_state.folder,'inbox');
console.log('PASS HQ Requests: bulk folder move, individual move back, and independent Archive and receipt state.');
sqlite.exec(readFileSync(new URL('../migrations/0004_work_contact_tickets_source_only.sql',migrations),'utf8'));
migrate('0014_work_contact_archive.sql');
const contactIds=['jill:contact:12345678-aaaa-4bbb-8ccc-123456789040',
  'jill:contact:12345678-aaaa-4bbb-8ccc-123456789041'];
const seedContact=sqlite.prepare('INSERT INTO jill_work_contact_tickets '+
  '(shop,ticket_id,source,body_sha256,claim_sha256,contact_json,created_at_ms,updated_at_ms) VALUES (?,?,?,?,?,?,?,?)');
for(const ticketId of contactIds)seedContact.run(shop,ticketId,'shopify_contact_bridge',
  'a'.repeat(64),'b'.repeat(64),'{"reason":"existing"}',1792480000000,1792480000000);
const contactOperation=(action,revision,n)=>({submission_id:contactIds[n],
  source_revision:1,management_revision:revision,action,
  operation_id:'jill:work:contact-archive:'+action+':12345678-aaaa-4bbb-8ccc-12345678904'+n});
const contactMove=contactIds.map((_,n)=>contactOperation('move_follow_up',0,n));
const contactInvoke=operations=>invoke({operations},{contact:true});
const oldContact='jill:contact:12345678-aaaa-4bbb-8ccc-123456789049';
const oldOperation='jill:work:contact-archive:remove:12345678-aaaa-4bbb-8ccc-123456789099';
seedContact.run(shop,oldContact,'shopify_contact_bridge',
  'a'.repeat(64),'b'.repeat(64),'{"reason":"existing"}',1792480000000,1792480000000);
sqlite.prepare('INSERT INTO jill_work_contact_archive '+
  '(shop,submission_id,is_removed,revision,management_revision,last_operation_id,updated_by_staff_id,updated_at_ms) '+
  'VALUES (?,?,?,?,?,?,?,?)').run(shop,oldContact,1,1,1,oldOperation,'123',1792480000000);
sqlite.prepare('INSERT INTO jill_work_contact_archive_operations '+
  '(shop,operation_id,submission_id,action,source_revision,expected_management_revision,committed_management_revision,actor_staff_id,committed_at_ms) '+
  'VALUES (?,?,?,?,?,?,?,?,?)').run(shop,oldOperation,oldContact,'remove',1,0,1,'123',1792480000000);
migrate('0018_work_contact_custom_folders.sql');
response=await contactInvoke([{submission_id:oldContact,source_revision:1,management_revision:0,
  action:'remove',operation_id:oldOperation}]);
const oldReceipt=(await response.json()).results[0];
assert.equal(oldReceipt.outcome,'already_committed');
assert.equal(oldReceipt.current_state.folder,'inbox');
assert.equal(oldReceipt.current_state.is_removed,1);
response=await contactInvoke(contactMove);
assert.equal(response.status,200);
response=await contactInvoke([contactOperation('remove',1,0)]);
assert.equal(response.status,200);
response=await contactInvoke([contactOperation('trash',2,0)]);
assert.equal(response.status,200);
response=await contactInvoke([contactOperation('restore_trash',3,0)]);
assert.equal(response.status,200);
const contactPlacement=await readWorkRequestManagementState({db,contact:true,submissionIds:contactIds});
const restored=contactPlacement.find(row=>row.submission_id===contactIds[0]);
assert.deepEqual(restored,{submission_id:contactIds[0],folder:'follow_up',is_removed:true,
  is_trashed:false,management_revision:4});
response=await contactInvoke([{...contactOperation('restore',4,0),source_revision:2}]);
assert.equal((await response.json()).results[0].outcome,'source_changed');
response=await contactInvoke([contactOperation('restore',4,0)]);
assert.equal(response.status,200);
response=await contactInvoke([contactMove[0]]);
assert.equal((await response.json()).results[0].outcome,'already_committed');
assert.equal(sqlite.prepare('SELECT state FROM jill_work_contact_tickets WHERE ticket_id=?')
  .get(contactIds[0]).state,'received');
console.log('PASS HQ Contact: bulk Move, Archive, Trash, Restore, stale source, and exact replay.');
for(let n=100;n<151;n++)seedContact.run(shop,
  'jill:contact:12345678-aaaa-4bbb-8ccc-'+String(n).padStart(12,'0'),
  'shopify_contact_bridge','a'.repeat(64),'b'.repeat(64),'{"reason":"existing"}',
  1792480000000,1792480000000);
const loadContactFolder=async(placement,page=0,authenticate=auth())=>{
  const result=await readWorkContactTicketInbox({
    request:new Request('https://work.example/app/contacts'),
    enabled:true,authenticate,db,placement,page,
  });
  return {status:result.status,body:await result.json()};
};
const inbox=await loadContactFolder('inbox');
assert.equal(inbox.body.matching_total,51);
assert.equal(inbox.body.records.length,50);
assert.equal(inbox.body.has_more,true);
const next=await loadContactFolder('inbox',1);
assert.equal(next.body.matching_total,51);
assert.equal(next.body.records.length,1);
assert.ok(!inbox.body.records.some(row=>row.ticket_id===next.body.records[0].ticket_id));
const followUpPage=await loadContactFolder('follow_up');
assert.equal(followUpPage.body.matching_total,2);
assert.equal(followUpPage.body.has_more,false);
assert.deepEqual(new Set(followUpPage.body.records.map(row=>row.ticket_id)),new Set(contactIds));
assert.equal((await loadContactFolder('inbox',0,auth(456,false))).status,403);
console.log('PASS HQ Contact: authoritative folder totals and pagination beyond 50 records.');
const snapshotResponse=await readWorkContactTicketInbox({
  request:new Request('https://work.example/app/contacts?selection=matching'),
  enabled:true,authenticate:auth(),db,placement:'inbox',selection:true,
});
const snapshot=await snapshotResponse.json();
assert.equal(snapshot.code,'selection_ready');
assert.equal(snapshot.selection.length,51);
assert.ok(snapshot.selection.some(row=>row.ticket_id===next.body.records[0].ticket_id));
const operations=snapshot.selection.map((row,index)=>({
  submission_id:row.ticket_id,source_revision:row.revision,
  management_revision:row.management_revision,action:'move_follow_up',
  operation_id:'jill:work:contact-archive:move_follow_up:12345678-aaaa-4bbb-8ccc-'+String(index+200).padStart(12,'0'),
}));
let moved=0;
for(const batch of [operations.slice(0,50),operations.slice(50)]){
  response=await contactInvoke(batch);
  assert.equal(response.status,200);
  moved+=(await response.json()).committed_count;
  response=await contactInvoke(batch);
  assert.ok((await response.json()).results.every(row=>row.outcome==='already_committed'));
}
assert.equal(moved,51);
assert.equal((await loadContactFolder('inbox')).body.matching_total,0);
assert.equal((await loadContactFolder('follow_up')).body.matching_total,53);
console.log('PASS HQ Contact: selection across 51 tickets, bounded execution and exact replay.');
const folder='folder:12345678-aaaa-4bbb-8ccc-123456789999';
const create={folder_id:folder,name:'Trade orders',expected_revision:0,
  operation_id:'jill:work:folder:'+uuid1};
const folderWrite=(command,authenticate=auth())=>handleWorkRequestFolderWrite({
  request:request(command),enabled:true,db,authenticate,
});
assert.equal((await folderWrite(create,auth(456,false))).status,403);
loseResponse=true;
assert.equal((await folderWrite(create)).status,503);
assert.equal((await folderWrite(create)).status,200);
const rename={...create,name:'Wholesale',expected_revision:1,operation_id:'jill:work:folder:'+uuid2};
assert.equal((await folderWrite(rename)).status,200);
assert.equal((await folderWrite(create)).status,200);
assert.equal((await folderWrite({...rename,operation_id:'jill:work:folder:'+uuid3})).status,409);
assert.equal((await folderWrite({...create,folder_id:'folder:'+uuid3,name:'wholesale',
  operation_id:'jill:work:folder:'+uuid3})).status,409);
const moveCommands=[id,id2].map((submission_id,index)=>({
  ...input(submission_id,'move_folder',operation('move_folder',index===0?uuid1:uuid2),
    state(submission_id).management_revision),
  folder_destination:folder,
}));
assert.equal((await invoke({operations:moveCommands})).status,200);
assert.equal(state(id).folder,folder);
assert.equal(state(id2).folder,folder);
response=await invoke({operations:[{...moveCommands[0],folder_destination:'folder:'+uuid3}]});
assert.equal((await response.json()).results[0].outcome,'operation_conflict');
assert.equal(state(id).folder,folder);
assert.equal(sqlite.prepare('SELECT name FROM jill_work_request_folders WHERE folder_id=?')
  .get(folder).name,'Wholesale');
console.log('PASS HQ Requests: custom folder creation, rename, bulk placement, lost ACK, collision and stale revision checks.');
const contactCustom=await readWorkRequestManagementState({db,contact:true,submissionIds:contactIds});
const contactCustomCommands=contactCustom.map((row,index)=>({
  submission_id:row.submission_id,source_revision:1,management_revision:row.management_revision,
  action:'move_folder',folder_destination:folder,
  operation_id:'jill:work:contact-archive:move_folder:'+(index===0?uuid1:uuid2),
}));
response=await contactInvoke(contactCustomCommands);
assert.equal(response.status,200);
assert.equal((await response.json()).committed_count,2);
const customPage=await loadContactFolder(folder);
assert.equal(customPage.body.matching_total,2);
assert.deepEqual(new Set(customPage.body.records.map(row=>row.ticket_id)),new Set(contactIds));
response=await contactInvoke([{...contactCustomCommands[0],folder_destination:'folder:'+uuid3}]);
assert.equal((await response.json()).results[0].outcome,'operation_conflict');
response=await contactInvoke(contactCustomCommands);
assert.ok((await response.json()).results.every(row=>row.outcome==='already_committed'));
assert.equal(state(id).folder,folder);
assert.equal((await loadContactFolder('follow_up')).body.matching_total,51);
console.log('PASS HQ Contact: shared folder placement, source-scoped filtering, and destination-bound exact replay.');
