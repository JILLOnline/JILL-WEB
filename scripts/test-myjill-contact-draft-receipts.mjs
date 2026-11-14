import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {retainOwnedContactDrafts,updateOwnedContactDraft}
 from '../shared/customer-contact-draft-ledger.mjs';
const ID='jill:contact:11111111-2222-4333-8444-555555555555';
const FOREIGN='jill:contact:22222222-2222-4333-8444-666666666666';
const OP='jill:customer:contact:reply:11111111-2222-4333-8444-555555555555';
const OTHER_OP='jill:customer:contact:reply:33333333-2222-4333-8444-555555555555';
const ticket=id=>({ticket_id:id,revision:1,status:'reviewing'});
const cmd={ticketId:ID,operationId:OP,expectedReplySequence:2,
 message:'Please make it purple.'};
const input=retainOwnedContactDrafts({},[ticket(ID),ticket(FOREIGN)]);
assert.deepEqual(Object.keys(input),[ID,FOREIGN]);
assert.equal(Object.isFrozen(input),true);
const typed=updateOwnedContactDraft(input,ID,{text:cmd.message,state:'idle'},
 {expectedOperationId:null});
assert.equal(typed[ID].text,cmd.message);
assert.equal(input[ID].text,'');
const started=updateOwnedContactDraft(typed,ID,{
 text:cmd.message,operation:cmd,state:'busy',busy:true,
},{expectedOperationId:null});
assert.equal(started[ID].operation.operationId,OP);
assert.equal(started[ID].state,'busy');
assert.equal(started[ID].busy,true);
assert.equal(updateOwnedContactDraft(started,ID,{
 text:'new text',state:'idle',
},{expectedOperationId:OP}),started,
 'Cannot edit a pending send');
assert.equal(updateOwnedContactDraft(started,ID,{
 operation:{...cmd,operationId:OTHER_OP},state:'busy',
},{expectedOperationId:OP}),started,
 'Cannot replace the operation on a pending send');
assert.equal(updateOwnedContactDraft(started,FOREIGN,{
 operation:cmd,state:'busy',text:cmd.message,busy:true,
},{expectedOperationId:null}),started,
 'Cannot apply Customer A ticket operation to Customer B ticket');
const resumed=retainOwnedContactDrafts(started,[ticket(ID),ticket(FOREIGN)]);
assert.equal(resumed[ID].state,'unconfirmed');
assert.equal(resumed[ID].busy,false);
assert.equal(resumed[ID].operation.operationId,OP);
assert.equal(resumed[ID].text,cmd.message);
const finish={text:'',operation:null,state:'confirmed',busy:false};
const expectedOperationId=OP;
const latest={state:'ready',ticket_id:ID,messages:[
 {author:'jill',source_sequence:1,text:'We received your request.'},
 {author:'customer',source_sequence:3,text:cmd.message},
]};
const receipt={state:'persisted_unconfirmed_readback',
 operation_id:OP,sequence:3};
assert.equal(updateOwnedContactDraft(resumed,ID,finish,{
 expectedOperationId,verifiedThread:latest,
}),resumed,
 'Matching text/sequence without operation ACK cannot confirm a send');
for(const badReceipt of [
 null,
 {...receipt,operation_id:OTHER_OP},
 {...receipt,sequence:4},
 {...receipt,state:'unconfirmed'},
]){
 assert.equal(updateOwnedContactDraft(resumed,ID,{
  acknowledgedSequence:3,
 },{expectedOperationId,serverReceipt:badReceipt}),resumed,
 'Forged, missing or crossed operation ACK cannot confirm a send');
}
const acked=updateOwnedContactDraft(resumed,ID,{
 acknowledgedSequence:3,
},{expectedOperationId,serverReceipt:receipt});
assert.equal(acked[ID].acknowledgedSequence,3);
const restoredAck=retainOwnedContactDrafts(acked,[ticket(ID),ticket(FOREIGN)]);
assert.equal(restoredAck[ID].acknowledgedSequence,3);
assert.equal(restoredAck[ID].operation.operationId,OP);
for(const invalid of [
 null,
 {...latest,state:'loading'},
 {...latest,ticket_id:FOREIGN},
 {...latest,messages:[]},
 {...latest,messages:[{author:'jill',source_sequence:3,text:cmd.message}]},
 {...latest,messages:[{author:'customer',source_sequence:3,text:'Changed'}]},
 {...latest,messages:[{author:'customer',source_sequence:4,text:cmd.message}]},
 {...latest,messages:latest.messages.concat(latest.messages[1])},
]){
 assert.equal(updateOwnedContactDraft(restoredAck,ID,finish,{
  expectedOperationId,verifiedThread:invalid,
 }),restoredAck,'No signed readback, no editor clearing');
}
const confirmed=updateOwnedContactDraft(restoredAck,ID,finish,{
 expectedOperationId,verifiedThread:latest,
});
assert.equal(confirmed[ID].state,'confirmed');
assert.equal(confirmed[ID].operation,null);
assert.equal(confirmed[ID].text,'');
assert.equal(confirmed[FOREIGN].state,'idle');
assert.equal(updateOwnedContactDraft(confirmed,ID,{
 state:'unconfirmed',busy:false,
},{expectedOperationId:OP}),confirmed,
 'Old finally cannot resurrect a cleared operation');
assert.equal(updateOwnedContactDraft(confirmed,ID,finish,{
 expectedOperationId:OP,verifiedThread:latest,
}),confirmed);
const dropped=retainOwnedContactDrafts(started,[ticket(FOREIGN)]);
assert.deepEqual(Object.keys(dropped),[FOREIGN]);
assert.equal(updateOwnedContactDraft(dropped,ID,{
 text:'late signed-out update',
},{expectedOperationId:OP}),dropped,
 'Old async callbacks cannot revive a foreign or removed ticket');
const failed=retainOwnedContactDrafts(started,[
 ticket(ID),ticket(ID),
]);
assert.equal(Object.keys(failed).length,0,'Malformed/duplicate signed lists fail closed');
assert.equal(Object.keys(retainOwnedContactDrafts(started,'invalid')).length,0);
assert.equal(Object.keys(retainOwnedContactDrafts(started,[])).length,0);

// Integration remains OFF: restoring helpers must not introduce a route or
// wire the historical screens into the currently shipped eight-route hub.
const {HUB_ROUTES}=await import('../extensions/jill-account-dashboard/src/hub/routes.mjs');
assert.equal(HUB_ROUTES.length,8);
assert.equal(HUB_ROUTES.some(r=>r.id==='contact-requests'),false);
const hub=readFileSync('extensions/jill-account-dashboard/src/hub/AccountHub.jsx','utf8');
assert.doesNotMatch(hub,/import .*ContactRequests/);
const manifest=readFileSync('services/jill-order-desk/app-home/wrangler.canary.jsonc','utf8');
assert.doesNotMatch(manifest,/JILL_WORK_CONTACT_(?:ACCOUNT|CLAIM|THREAD|CUSTOMER_REPLIES)_ENABLED/);
console.log('PASS Contact receipt ledger: exact ACK + thread before clear, immutable retry identity, stale/foreign callback rejection, owned-ticket pruning; eight-route hub and Contact gates unchanged.');
