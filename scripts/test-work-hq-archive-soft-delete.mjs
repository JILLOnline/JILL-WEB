// Local-only authenticated management command test; never touches real D1.
import assert from 'node:assert/strict';
import {readWorkRequestManagementState,handleWorkArchiveWrite}
  from '../services/jill-order-desk/work-request-archive-store.mjs';
const shop='jill-work.myshopify.com';
const id='jill:12345678-aaaa-bbbb-cccc-123456789012';
const id2='jill:12345678-aaaa-bbbb-cccc-123456789013';
const authority={shop,environment:'WORK',app_client_id:'f8e1ebdbae84490dc8ea5b133637e6c0',owner_staff_id:'123',policy_version:1};
const session=(staffId=123,owner=true)=>({shop,isOnline:true,expires:new Date(Date.now()+600000),onlineAccessInfo:{associated_user:{id:staffId,account_owner:owner},associated_user_scope:'read_orders,write_orders'}});
const auth=(staffId=123,owner=true)=>({admin:async()=>({session:session(staffId,owner)})});
const record=submission_id=>({submission_id,revision:5,customer_status:'received',internal_status:'new',submitted_at:'2026-10-20T00:00:00Z',updated_at:'2026-10-20T00:00:00Z',date_needed:'',fulfillment:'pickup',item_count:1});
const source={version:1,operation:'custom_order.merchant.list.result',ok:true,shop,complete:true,records:[record(id),record(id2)]};
const rows=new Map(),ops=new Map(),sqls=[];
const db={
  prepare(sql){return {bind(...args){return {sql,params:args,
    first:async()=>{
      sqls.push(sql);
      if(sql.includes('jill_merchant_authority'))return authority;
      if(sql.includes('jill_merchant_grants'))return null;
      if(sql.includes('archive_operations'))return ops.get(args[1])??null;
      if(sql.includes('jill_work_request_archive'))return rows.get(args[1])??null;
      throw Error('Unexpected SQL');
    },
    all:async()=>({success:true,results:[...rows.entries()].map(([submission_id,row])=>({submission_id,is_removed:row.is_removed,management_revision:row.management_revision}))}),
  };}};},
  batch:async statements=>{
    assert.equal(statements.length,2);
    const [a,b]=statements;
    assert.match(a.sql,/WHERE jill_work_request_archive\.management_revision=\?/);
    assert.match(b.sql,/INSERT INTO jill_work_request_archive_operations/);
    const existing=rows.get(a.params[1]);
    const expected=a.params[8];
    if((!existing&&expected===0)||(existing&&existing.management_revision===expected)){
      rows.set(a.params[1],{is_removed:a.params[2],revision:a.params[3],management_revision:a.params[4],last_operation_id:a.params[5]});
    }
    const state=rows.get(b.params[10]);
    if(state?.last_operation_id===b.params[11]&&state.management_revision===b.params[12]){
      ops.set(b.params[1],{submission_id:b.params[2],action:b.params[3],source_revision:b.params[4],expected_management_revision:b.params[5],committed_management_revision:b.params[6]});
    }
    sqls.push(a.sql,b.sql);
    return [{success:true},{success:true}];
  },
};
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
assert.deepEqual(await readWorkRequestManagementState({db}),[{submission_id:id,is_removed:true,management_revision:1}]);

response=await invoke({operations:[input(id,'restore',operation('restore',uuid2),1)]});
assert.equal(response.status,200);body=await response.json();
assert.equal(body.results[0].outcome,'committed');assert.equal(rows.get(id).management_revision,2);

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
assert.equal(rows.get(id).is_removed,0);assert.equal(rows.get(id2).is_removed,1);
for(const sql of sqls)assert.doesNotMatch(sql,/\bDELETE\b|\bDROP\b/i);
console.log('PASS HQ WORK: independent management CAS, durable per-item receipts, exact recovery, and honest bulk partial results.');
