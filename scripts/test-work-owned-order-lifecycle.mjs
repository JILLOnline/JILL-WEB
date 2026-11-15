// Mount actual CustomOrders; only Shopify identity/network are fixture boundaries.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {parseHTML} from 'linkedom';
const {window}=parseHTML('<html><body><main id="test"></main></body></html>');
Object.assign(globalThis,{window,document:window.document,HTMLElement:window.HTMLElement,Event:window.Event});
const {h,render}=await import('preact');const {act}=await import('preact/test-utils');
const out=path.resolve('node_modules/.jill-owned-order-tests/orders.mjs');
await build({entryPoints:['extensions/jill-account-dashboard/src/pages/CustomOrders.jsx'],outfile:out,bundle:true,platform:'node',format:'esm',jsx:'automatic',jsxImportSource:'preact',external:['preact','preact/hooks','preact/jsx-runtime']});
const {default:Orders}=await import(pathToFileURL(out).href),host=document.getElementById('test');
const listeners=new Set();globalThis.navigation={addEventListener:(_t,fn)=>listeners.add(fn),removeEventListener:(_t,fn)=>listeners.delete(fn)};
const A='gid://shopify/Customer/111',B='gid://shopify/Customer/222';let principal=A,identityCalls=0,reads=0,failToken=false,handler;
globalThis.shopify={sessionToken:{get:async()=>{if(failToken)throw Error('expired');return ('signed-synthetic-'+principal).repeat(2);}}};
const payload=(label)=>({version:1,operation:'custom_order.account.list.result',ok:true,orders:[{submission_id:'jill:owned-'+label,summary:{items:[{title:label,quantity:1}],date_needed:'',fulfillment:'pickup'},status:'received',revision:1,updated_at:'',timeline:[{status:'received',note:'',occurred_at:''}],native_order:{state:'unavailable',order:null}}]});
globalThis.fetch=async(url,options)=>{
 if(url==='shopify://customer-account/api/2026-07/graphql.json'){identityCalls++;return Response.json({data:{customer:principal?{id:principal,displayName:'Synthetic'}:null}});}
 reads++;assert(options.signal);return handler(options);
};
const flush=async()=>{for(let phase=0;phase<4;phase++)await act(async()=>{for(let i=0;i<16;i++)await Promise.resolve();});};
const refresh=async()=>{await act(()=>{for(const fn of [...listeners])fn();});await flush();};
const mount=async props=>{await act(()=>render(h(Orders,props),host));await flush();};
const unmount=async()=>{await act(()=>render(null,host));await flush();};
handler=async()=>Response.json(payload('DEFAULT'));await mount({});assert.equal(identityCalls,0,'OFF preserves original reader without extra identity query');assert.match(host.textContent,/DEFAULT/);await unmount();
principal=A;handler=async()=>Response.json(payload('ACCOUNT_A'));await mount({nativeOrdersEnabled:true});assert.match(host.textContent,/ACCOUNT_A/);
principal=B;handler=async()=>Response.json(payload('ACCOUNT_B'));await refresh();assert.match(host.textContent,/ACCOUNT_B/);assert.doesNotMatch(host.textContent,/ACCOUNT_A/);
principal=A;handler=async()=>Response.json(payload('ACCOUNT_A_AGAIN'));await refresh();assert.match(host.textContent,/ACCOUNT_A_AGAIN/);assert.doesNotMatch(host.textContent,/ACCOUNT_B/);
principal=null;const beforeLogout=reads;await refresh();assert.doesNotMatch(host.textContent,/ACCOUNT_A|ACCOUNT_B/);assert.equal(reads,beforeLogout,'logout performs no private reads');
principal=A;handler=async()=>Response.json(payload('AFTER_LOGIN'));await refresh();assert.match(host.textContent,/AFTER_LOGIN/);
failToken=true;await refresh();assert.doesNotMatch(host.textContent,/AFTER_LOGIN/);failToken=false;
// A pending A response is invalidated before B becomes readable.
let release;principal=A;handler=()=>new Promise(r=>release=r);await refresh();
principal=B;handler=async()=>Response.json(payload('NEW_ACCOUNT_B'));await refresh();assert.match(host.textContent,/NEW_ACCOUNT_B/);
release(Response.json(payload('STALE_ACCOUNT_A')));await flush();assert.match(host.textContent,/NEW_ACCOUNT_B/);assert.doesNotMatch(host.textContent,/STALE_ACCOUNT_A/);
// An expired transport invalidates the entire shared account lease.
handler=async()=>new Response('{}',{status:401});await refresh();assert.doesNotMatch(host.textContent,/NEW_ACCOUNT_B/);
await unmount();assert.equal(listeners.size,0);
console.log('PASS actual My JILL CustomOrders lifecycle with existing account scope: A→B→A, sign-out, token expiry, 401 invalidation, stale pending response suppression; default-OFF unchanged reader, no new route, UI or auth system. No screenshots/provider operations.');
