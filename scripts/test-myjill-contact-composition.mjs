// Real historical Preact composition, mocked transport boundary only.
// No native Shopify rendering, real customer token, provider or screenshots.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {parseHTML} from 'linkedom';
const {window}=parseHTML('<html><body><main id="test"></main></body></html>');
Object.assign(globalThis,{window,document:window.document,HTMLElement:window.HTMLElement,Event:window.Event});
const {h,render}=await import('preact');
const {act}=await import('preact/test-utils');
const out=path.resolve('node_modules/.jill-contact-tests/contact-composition.mjs');
await build({entryPoints:['extensions/jill-account-dashboard/src/contact/ContactComposition.jsx'],outfile:out,bundle:true,platform:'node',format:'esm',jsx:'automatic',jsxImportSource:'preact',external:['preact','preact/hooks','preact/jsx-runtime']});
const {default:Contact}=await import(pathToFileURL(out).href);
const host=document.getElementById('test');
const id='jill:contact:11111111-2222-4333-8444-555555555555';
const at='2026-10-23T12:00:00.000Z';
const ticket={ticket_id:id,revision:1,reason:'custom',status:'reviewing',created_at:at,updated_at:at,thread_version:1,reply_enabled:false};
const list=()=>Response.json({version:1,operation:'jill.contact.account.list.result',shop:'jill-work.myshopify.com',ok:true,tickets:[ticket]});
const v1=()=>Response.json({version:1,operation:'jill.contact.account.thread.result',shop:'jill-work.myshopify.com',ok:true,thread:{ticket_id:id,revision:1,status:'reviewing',reply_enabled:false,read_receipt_available:false,messages:[{sequence:1,author:'jill',message:'Verified public message.',created_at:at,actor_staff_id:'PRIVATE_STAFF'}]}});
const v2=(message=null)=>Response.json({version:2,operation:'jill.contact.account.conversation.result',shop:'jill-work.myshopify.com',ok:true,thread:{ticket_id:id,revision:1,status:'reviewing',reply_enabled:true,read_receipt_available:false,delivery_verified:false,unread_count:null,messages:message?[{sequence:1,source_sequence:1,author:'customer',message,created_at:at}]:[]}});
let tokens=0,calls=[];let handler=()=>{throw Error('OFF network call');};
globalThis.shopify={sessionToken:{get:async()=>{tokens++;return 'synthetic-signed-session-'.repeat(4);}}};
globalThis.fetch=async(url,options)=>{
 const body=JSON.parse(options.body||'{}');calls.push({path:new URL(url).pathname,body,signal:options.signal});
 assert.match(options.headers.Authorization,/^Bearer synthetic-signed-session-/);
 assert.equal(options.method,'POST');return handler(new URL(url).pathname,body,options);
};
const flush=async()=>{await act(async()=>{for(let i=0;i<16;i++)await Promise.resolve();});};
const mount=async(props={})=>{await act(()=>render(h(Contact,props),host));await flush();};
const unmount=async()=>{await act(()=>render(null,host));await flush();};
const button=text=>[...host.querySelectorAll('s-button')].find(n=>n.textContent.trim()===text);
const click=async text=>{const b=button(text);assert.ok(b,'Missing '+text);assert.ok(!b.disabled);await act(()=>b.dispatchEvent(new window.Event('click',{bubbles:true})));await flush();};
const input=async(selector,value)=>{const n=host.querySelector(selector);assert.ok(n,selector);n.value=value;await act(()=>n.dispatchEvent(new window.Event('input',{bubbles:true})));await flush();};
const reset=async()=>{await unmount();calls=[];tokens=0;};

// Every default and partial opt-in must remain disconnected without a token.
for(const props of [{},{enabled:'true',threadEnabled:true,replyEnabled:true},{threadEnabled:true,replyEnabled:true}]){
 await mount(props);assert.match(host.textContent,/not connected/);assert.equal(tokens,0);assert.equal(calls.length,0);await unmount();
}
// A denied signed list renders no ticket, claim action or reply controls.
handler=()=>new Response('{}',{status:403});
await mount({enabled:true,threadEnabled:true,replyEnabled:true});
assert.match(host.textContent,/couldn't verify Contact Requests/);assert.equal(button('Link verified ticket'),undefined);assert.equal(host.querySelector('s-text-area'),null);assert.equal(calls.length,1);
await reset();
// Independent thread gate prevents conversation reads despite reply opt-in.
handler=p=>{assert.equal(p,'/jill-contact-account');return list();};
await mount({enabled:true,replyEnabled:true});assert.match(host.textContent,/history is not connected/);assert.equal(button('View conversation & replies'),undefined);assert.equal(calls.length,1);await reset();
// Existing V1 component consumes the real recovered public reader.
handler=p=>p==='/jill-contact-account'?list():v1();
await mount({enabled:true,threadEnabled:true});await click('View verified conversation');
assert.match(host.textContent,/Verified public message/);assert.doesNotMatch(host.textContent,/PRIVATE_STAFF/);assert.equal(calls.at(-1).path,'/jill-contact-thread');await reset();
// Claim UI passes exact possession proof; a refusal creates no success claim.
handler=p=>p==='/jill-contact-account'?list():new Response('{}',{status:409});
await mount({enabled:true});await input('s-text-field[label="Contact ticket ID"]',id);await input('s-text-field[label="Private claim code"]','A'.repeat(43));await click('Link verified ticket');
assert.equal(calls.at(-1).path,'/jill-contact-claim');assert.deepEqual(calls.at(-1).body,{ticket_id:id,claim_token:'A'.repeat(43)});assert.match(host.textContent,/could not be linked/);await reset();
// Reply uncertainty must retain the SAME op. Matching text in readback cannot
// clear it without that operation's ACK, even if another tab sent the text.
let attempts=0,command=null;
handler=(p,body)=>{
 if(p==='/jill-contact-account')return list();
 if(p==='/jill-contact-conversation-v2')return v2(command?.message);
 assert.equal(p,'/jill-contact-reply');attempts++;
 if(!command)command=body;else assert.deepEqual(body,command,'Retry must preserve immutable command');
 if(attempts===1)throw Error('Synthetic uncertain reply');
 return Response.json({ok:true,version:1,operation:'jill.contact.customer.reply.result',code:'already_persisted',ticket_id:id,operation_id:body.operation_id,sequence:1});
};
await mount({enabled:true,threadEnabled:true,replyEnabled:true});await click('View conversation & replies');
await input('s-text-area','Purple, please.');await click('Send reply');
assert.match(host.textContent,/has not been confirmed using both/);assert.equal(host.querySelector('s-text-area').value,'Purple, please.');assert.ok(button('Retry same reply'));
await click('Retry same reply');assert.equal(attempts,2);assert.match(host.textContent,/reply appears in the verified conversation/);assert.equal(host.querySelector('s-text-area').value,'');await reset();
// Disable while a signed list is pending; an adapter ignoring AbortSignal
// still cannot render a late owned record or create a reply/claim operation.
let resolveList;
handler=()=>new Promise(r=>{resolveList=r;});
await mount({enabled:true,threadEnabled:true,replyEnabled:true});assert.equal(calls.length,1);const pendingSignal=calls[0].signal;
await mount({enabled:false,threadEnabled:true,replyEnabled:true});assert.equal(pendingSignal.aborted,true);
resolveList(list());await flush();assert.match(host.textContent,/history is not connected/);assert.doesNotMatch(host.textContent,new RegExp(id));assert.equal(button('Link verified ticket'),undefined);assert.equal(calls.length,1);await reset();
// Also discard an already loaded screen synchronously on OFF transition.
handler=()=>list();await mount({enabled:true});assert.match(host.textContent,new RegExp(id));
await act(()=>render(h(Contact,{enabled:false}),host));assert.doesNotMatch(host.textContent,new RegExp(id));await flush();await reset();
const {HUB_ROUTES}=await import('../extensions/jill-account-dashboard/src/hub/routes.mjs');
assert.equal(HUB_ROUTES.length,8);assert.equal(HUB_ROUTES.some(r=>r.id==='contact-requests'),false);
assert.doesNotMatch(readFileSync('extensions/jill-account-dashboard/src/hub/AccountHub.jsx','utf8'),/ContactComposition|ContactRequests/);
console.log('PASS isolated Contact composition: default-OFF/partial gates zero calls, denied list, V1 read, private-code refusal, V2 immutable retry + exact ACK/readback, aborted/stale list and immediate OFF clearing; hub unchanged.');
