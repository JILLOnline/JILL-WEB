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
// Model the existing platform custom-field value property in the test DOM.
for(const tag of ['s-text-area','s-text-field'])window.customElements.define(tag,class extends window.HTMLElement{
 get value(){return this.getAttribute('value')??'';}
 set value(value){this.setAttribute('value',String(value));}
});
const {h,render}=await import('preact');
const {act}=await import('preact/test-utils');
const out=path.resolve('node_modules/.jill-contact-tests/contact-composition.mjs');
await build({entryPoints:['extensions/jill-account-dashboard/src/contact/ContactComposition.jsx'],outfile:out,bundle:true,platform:'node',format:'esm',jsx:'automatic',jsxImportSource:'preact',external:['preact','preact/hooks','preact/jsx-runtime']});
const {default:Contact}=await import(pathToFileURL(out).href);
const host=document.getElementById('test');
const identityListeners=new Set();
globalThis.navigation={addEventListener:(_type,fn)=>identityListeners.add(fn),removeEventListener:(_type,fn)=>identityListeners.delete(fn)};
const A='gid://shopify/Customer/111',B='gid://shopify/Customer/222';
let principal=A;
const identity=(gid=principal)=>Response.json({data:{customer:gid?{id:gid,displayName:'Synthetic account'}:null}});
let identityResponse=()=>identity();

const id='jill:contact:11111111-2222-4333-8444-555555555555';
const at='2026-10-23T12:00:00.000Z';
const ticket={ticket_id:id,revision:1,reason:'custom',status:'reviewing',created_at:at,updated_at:at,thread_version:1,reply_enabled:false};
const list=()=>Response.json({version:1,operation:'jill.contact.account.list.result',shop:'jill-work.myshopify.com',ok:true,tickets:[ticket]});
const v1=()=>Response.json({version:1,operation:'jill.contact.account.thread.result',shop:'jill-work.myshopify.com',ok:true,thread:{ticket_id:id,revision:1,status:'reviewing',reply_enabled:false,read_receipt_available:false,messages:[{sequence:1,author:'jill',message:'Verified public message.',created_at:at,actor_staff_id:'PRIVATE_STAFF'}]}});
const v2=(message=null)=>Response.json({version:2,operation:'jill.contact.account.conversation.result',shop:'jill-work.myshopify.com',ok:true,thread:{ticket_id:id,revision:1,status:'reviewing',reply_enabled:true,read_receipt_available:false,delivery_verified:false,unread_count:null,messages:message?[{sequence:1,source_sequence:1,author:'customer',message,created_at:at}]:[]}});
let tokens=0,calls=[];let handler=()=>{throw Error('OFF network call');};
globalThis.shopify={sessionToken:{get:async()=>{tokens++;return ('synthetic-signed-session-'+principal+'-').repeat(2);}}};
globalThis.fetch=async(url,options)=>{
 if(url==='shopify://customer-account/api/2026-07/graphql.json')return identityResponse();
 const body=JSON.parse(options.body||'{}');calls.push({path:new URL(url).pathname,body,signal:options.signal,authorization:options.headers.Authorization});
 assert.match(options.headers.Authorization,/^Bearer synthetic-signed-session-/);
 assert.equal(options.method,'POST');return handler(new URL(url).pathname,body,options);
};
// Drain the sequential identity -> owned-screen -> response-body/effect stages.
const flush=async()=>{for(let phase=0;phase<4;phase++)await act(async()=>{for(let i=0;i<16;i++)await Promise.resolve();});};
const refreshIdentity=async()=>{await act(()=>{for(const listener of [...identityListeners])listener();});await flush();};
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
await refreshIdentity();await click('View conversation & replies');
assert.equal(host.querySelector('s-text-area').value,'Purple, please.');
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
// Identity transitions fence the actual composition and its ONE draft owner.
const bid='jill:contact:22222222-2222-4333-8444-555555555555';
const ticketFor=who=>who===A?id:bid;
const ownedList=who=>Response.json({version:1,operation:'jill.contact.account.list.result',shop:'jill-work.myshopify.com',ok:true,tickets:[{...ticket,ticket_id:ticketFor(who)}]});
const ownedThread=async(who,message=null)=>{const data=await v2(message).json();data.thread.ticket_id=ticketFor(who);return Response.json(data);};
const flags={enabled:true,threadEnabled:true,replyEnabled:true};
handler=p=>p==='/jill-contact-account'?ownedList(principal):ownedThread(principal);
principal=A;await mount(flags);await click('View conversation & replies');await input('s-text-area','A private draft');
principal=B;await refreshIdentity();assert.doesNotMatch(host.textContent,/A private draft/);assert.doesNotMatch(host.textContent,new RegExp(id));assert.match(host.textContent,new RegExp(bid));
await click('View conversation & replies');assert.equal(host.querySelector('s-text-area').value,'');await input('s-text-area','B private draft');
principal=A;await refreshIdentity();assert.doesNotMatch(host.textContent,/B private draft/);assert.doesNotMatch(host.textContent,new RegExp(bid));await click('View conversation & replies');assert.equal(host.querySelector('s-text-area').value,'');
await input('s-text-area','Must disappear on logout');const signedOutButton=button('Send reply');
principal=null;await refreshIdentity();assert.equal(host.querySelector('s-text-area'),null);assert.doesNotMatch(host.textContent,new RegExp(id));
const signedOutCalls=calls.length;await act(()=>signedOutButton.dispatchEvent(new window.Event('click',{bubbles:true})));await flush();assert.equal(calls.length,signedOutCalls);await reset();
// Expired Contact authorization invalidates the whole private scope, not just
// one widget. A stale button cannot acquire another token or send afterward.
principal=A;handler=p=>p==='/jill-contact-account'?ownedList(A):ownedThread(A);await mount(flags);await click('View conversation & replies');await input('s-text-area','Expired draft');const expiredButton=button('Send reply');
handler=()=>new Response('{}',{status:401});await click('Refresh verified inquiries');assert.equal(host.querySelector('s-text-area'),null);assert.doesNotMatch(host.textContent,new RegExp(id));
const expiredCalls=calls.length;await act(()=>expiredButton.dispatchEvent(new window.Event('click',{bubbles:true})));await flush();assert.equal(calls.length,expiredCalls);await reset();
// A token-provider failure also clears the verified scope immediately.
handler=p=>p==='/jill-contact-account'?ownedList(A):ownedThread(A);await mount(flags);const getToken=shopify.sessionToken.get;shopify.sessionToken.get=async()=>{throw Error('expired session');};await click('Refresh verified inquiries');assert.doesNotMatch(host.textContent,new RegExp(id));assert.equal(host.querySelector('s-text-field'),null);shopify.sessionToken.get=getToken;await reset();
// A->B->A while an old POST is unresolved: the old ACK must not trigger an
// A-ticket read using B's token or resurrect the first A session's operation.
let resolvePost,oldCommand;
handler=(p,body)=>{if(p==='/jill-contact-account')return ownedList(principal);if(p==='/jill-contact-conversation-v2')return ownedThread(principal);oldCommand=body;return new Promise(r=>{resolvePost=r;});};
await mount(flags);await click('View conversation & replies');await input('s-text-area','Old A operation');await click('Send reply');const postSignal=calls.at(-1).signal;
principal=B;await refreshIdentity();assert.equal(postSignal.aborted,true);assert.match(host.textContent,new RegExp(bid));
principal=A;await refreshIdentity();await click('View conversation & replies');await input('s-text-area','New A draft');
const beforeLate=calls.length;resolvePost(Response.json({ok:true,version:1,operation:'jill.contact.customer.reply.result',code:'reply_saved',ticket_id:id,operation_id:oldCommand.operation_id,sequence:1}));await flush();assert.equal(calls.length,beforeLate,'Old POST must not launch a readback under a new session');assert.equal(host.querySelector('s-text-area').value,'New A draft');
assert.equal(calls.some(c=>c.body.ticket_id===id&&c.authorization.includes(B)),false);await reset();
// A late signed thread read may not repopulate B's freshly verified list.
let resolveThread;
handler=p=>p==='/jill-contact-account'?ownedList(principal):new Promise(r=>{resolveThread=r;});
principal=A;await mount(flags);await click('View conversation & replies');principal=B;await refreshIdentity();resolveThread(await ownedThread(A,'A_PRIVATE_LATE'));await flush();assert.doesNotMatch(host.textContent,/A_PRIVATE_LATE/);assert.match(host.textContent,new RegExp(bid));await reset();
// Out-of-order native principal reads cannot replace a newer verified owner.
let resolveIdentity;
principal=A;identityResponse=()=>new Promise(r=>{resolveIdentity=r;});await mount(flags);
principal=B;identityResponse=()=>identity(B);handler=()=>ownedList(B);await refreshIdentity();assert.match(host.textContent,new RegExp(bid));resolveIdentity(identity(A));await flush();assert.match(host.textContent,new RegExp(bid));assert.doesNotMatch(host.textContent,new RegExp(id));await reset();
// Missing/invalid principal and expired native query never start Contact reads.
for(const response of [()=>identity(null),()=>identity('typed-email-is-not-identity'),()=>new Response('{}',{status:401})]){
 identityResponse=response;handler=()=>{throw Error('Unverified principal used');};await mount(flags);assert.equal(calls.length,0);assert.equal(tokens,0);await reset();
}
identityResponse=()=>identity(A);principal=A;
const {HUB_ROUTES}=await import('../extensions/jill-account-dashboard/src/hub/routes.mjs');
assert.equal(HUB_ROUTES.length,8);assert.equal(HUB_ROUTES.some(r=>r.id==='contact-requests'),false);
assert.doesNotMatch(readFileSync('extensions/jill-account-dashboard/src/hub/AccountHub.jsx','utf8'),/ContactComposition|ContactRequests/);
console.log('PASS verified-account Contact lifecycle (A/B/A, sign-out, expired token/query, POST/thread/principal races, same-owner receipt recovery); isolated composition: default-OFF/partial gates zero calls, denied list, V1 read, private-code refusal, V2 immutable retry + exact ACK/readback, aborted/stale list and immediate OFF clearing; hub unchanged.');
