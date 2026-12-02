import assert from 'node:assert/strict';
import fs from 'node:fs';
import {accountConnection,createCustomerAccountConnection} from '../shared/customer-account-connection.mjs';
import {loadWorkCustomerContactTickets} from '../shared/customer-contact-tickets.mjs';
const LIVE='https://jill-account-gateway-live.jill-work-custom-orders.workers.dev';
assert.deepEqual(accountConnection,{shop:'jqtdgr-1y.myshopify.com',gateway:LIVE});
assert.deepEqual(createCustomerAccountConnection({stage:'work'}),{shop:'jill-work.myshopify.com',gateway:'https://jill-work-custom-orders-qa.jill-work-custom-orders.workers.dev'});
for(const gateway of ['https://jill-work-custom-orders-qa.jill-work-custom-orders.workers.dev','https://other.jill-work-custom-orders.workers.dev','https://example.com','http://jill-account-gateway-live.jill-work-custom-orders.workers.dev','https://jill-account-gateway-live.jill-work-custom-orders.workers.dev/path']) assert.throws(()=>createCustomerAccountConnection({stage:'live',gateway}));
const ext=fs.readFileSync(new URL('../extensions/jill-account-dashboard/shopify.extension.toml',import.meta.url),'utf8');
assert.match(ext,/uid = \"2f093e56-265e-4263-57fc-eb7b7a8a3f49ccd3b19a\"/);
assert.match(ext,/network_access = true/);
assert.match(ext,/module = \".\/src\/Dashboard.jsx\"/);
for(const [file,uid] of [['jill-account-coupons','dfb3e6f0-162d-b114-19a1-d854706d0d45166f43aa'],['jill-account-home','923e30e6-dbf9-f48a-57a6-0dbd1ab57763f55ebbde']]){const t=fs.readFileSync(new URL('../extensions/'+file+'/shopify.extension.toml',import.meta.url),'utf8');assert.ok(t.includes(uid));}
let contacted='';
const contact=await loadWorkCustomerContactTickets({enabled:true,
 sessionToken:{get:async()=> 'x'.repeat(40)},
 request:async(url,options)=>{contacted=url;assert.equal(options.method,'POST');assert.equal(options.body,'');assert.match(options.headers.Authorization,/^Bearer /);return Response.json({version:1,operation:'jill.contact.account.list.result',ok:true,shop:accountConnection.shop,tickets:[]});},
});
assert.equal(contacted,LIVE+'/jill-contact-account');
assert.deepEqual(contact,{state:'ready',tickets:[]});
console.log('LIVE account profile, gateway allowlist, network capability, and three extension identities passed.');
