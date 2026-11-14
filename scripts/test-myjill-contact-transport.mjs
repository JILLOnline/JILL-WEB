// Restored public Contact transports: no UI, real JWT, provider or database.
import assert from 'node:assert/strict';
import {WORK_CUSTOM_ORDER_ACCOUNT_URL} from '../shared/customer-custom-orders.mjs';
import {WORK_CONTACT_ACCOUNT_URL,loadWorkCustomerContactTickets,projectVerifiedContactTicketList} from '../shared/customer-contact-tickets.mjs';
import {WORK_CONTACT_THREAD_URL,loadOwnedContactThread,projectOwnedContactThread} from '../shared/customer-contact-thread.mjs';
import {loadOwnedContactConversationV2,postOwnedContactReply,WORK_CONTACT_CONVERSATION_V2_URL,WORK_CONTACT_REPLY_URL} from '../shared/customer-contact-conversation-v2.mjs';
const id='jill:contact:11111111-2222-4333-8444-555555555555';
const other='jill:contact:22222222-2222-4333-8444-555555555555';
const at='2026-10-23T12:00:00.000Z';
const ticket={ticket_id:id,revision:1,reason:'custom',status:'reviewing',created_at:at,updated_at:at,thread_version:1,reply_enabled:false};
const list={version:1,operation:'jill.contact.account.list.result',ok:true,shop:'jill-work.myshopify.com',tickets:[ticket]};
const thread={version:1,operation:'jill.contact.account.thread.result',ok:true,shop:list.shop,thread:{ticket_id:id,status:'reviewing',revision:1,reply_enabled:false,read_receipt_available:false,messages:[{sequence:1,author:'jill',message:'We are reviewing your request.',created_at:at,actor_staff_id:'PRIVATE_STAFF',owner_customer_gid:'PRIVATE_OWNER'}]}};
for(const [url,path] of [[WORK_CONTACT_ACCOUNT_URL,'/jill-contact-account'],[WORK_CONTACT_THREAD_URL,'/jill-contact-thread'],[WORK_CONTACT_CONVERSATION_V2_URL,'/jill-contact-conversation-v2'],[WORK_CONTACT_REPLY_URL,'/jill-contact-reply']]){
 assert.equal(url,new URL(path,WORK_CUSTOM_ORDER_ACCOUNT_URL).href);
}
let tokens=0,requests=0;
const sessionToken={get:async()=>{tokens++;return 'synthetic-signed-token-'.repeat(4);}};
const request=async(url,options)=>{
 requests++;assert.equal(options.method,'POST');assert.match(options.headers.Authorization,/^Bearer synthetic-signed-token-/);
 assert.equal(options.headers['Content-Type'],'application/json');assert.equal('customer_gid' in JSON.parse(options.body||'{}'),false);
 if(url===WORK_CONTACT_ACCOUNT_URL){assert.equal(options.body,'');return Response.json(list);}
 assert.equal(url,WORK_CONTACT_THREAD_URL);assert.deepEqual(JSON.parse(options.body),{ticket_id:id});return Response.json(thread);
};
// Importing V2 is now possible even when all capabilities remain disconnected.
for(const load of [loadWorkCustomerContactTickets,loadOwnedContactThread,loadOwnedContactConversationV2,postOwnedContactReply]){
 assert.equal((await load({sessionToken,request,ticketId:id})).state,'not_connected');
}
assert.equal(tokens,0);assert.equal(requests,0);
assert.equal((await loadWorkCustomerContactTickets({enabled:true,sessionToken,request})).tickets[0].ticket_id,id);
for(let n=0;n<2;n++){
 const result=await loadOwnedContactThread({enabled:true,sessionToken,request,ticketId:id});
 assert.equal(result.messages[0].text,thread.thread.messages[0].message);assert.equal(JSON.stringify(result).includes('PRIVATE_'),false);
 assert.equal(result.reply_enabled,false);assert.equal(result.read_receipt_available,false);assert.equal(Object.isFrozen(result.messages[0]),true);
}
assert.equal(tokens,3,'A fresh token is acquired on each read');assert.equal(requests,3);
for(const bad of [
 {...thread,shop:'other.myshopify.com'},
 {...thread,version:2},
 {...thread,thread:{...thread.thread,ticket_id:other}},
 {...thread,thread:{...thread.thread,reply_enabled:true}},
 {...thread,thread:{...thread.thread,read_receipt_available:true}},
 {...thread,thread:{...thread.thread,messages:[{...thread.thread.messages[0],sequence:2}]}},
 {...thread,thread:{...thread.thread,messages:[{...thread.thread.messages[0],author:'customer'}]}},
 {...thread,thread:{...thread.thread,messages:Array(51).fill(thread.thread.messages[0])}},
])assert.throws(()=>projectOwnedContactThread(bad,id),/contact_thread_unverified/);
for(const tickets of [[ticket,ticket],[{...ticket,reply_enabled:true}],Array(21).fill(ticket),[{...ticket,updated_at:'2026-10-22T12:00:00Z'}]]){
 assert.throws(()=>projectVerifiedContactTicketList({...list,tickets}),/contact_account_unverified/);
}
for(const load of [loadWorkCustomerContactTickets,loadOwnedContactThread]){
 const opts={enabled:true,sessionToken,request,ticketId:id};
 const controller=new AbortController();controller.abort();
 const before=tokens;await assert.rejects(()=>load({...opts,signal:controller.signal}),/AbortError/);assert.equal(tokens,before);
 const count=requests;await assert.rejects(()=>load({...opts,sessionToken:{get:async()=>''}}));assert.equal(requests,count);
 for(const response of [
  ()=>new Response('{}',{status:403}),
  ()=>new Response('x'.repeat(65537)),
  ()=>new Response('{}',{headers:{'content-length':'65537'}}),
  ()=>new Response(Uint8Array.of(0xff)),
  ()=>new Response('{'),
 ])await assert.rejects(()=>load({...opts,request:async()=>response()}));
}
console.log('PASS Contact transport closure: importable V1/V2, fixed WORK URLs, default-OFF zero calls, fresh tokens, exact ticket/private-field bounds, malformed/oversized/aborted read refusal.');
