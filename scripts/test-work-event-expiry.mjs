import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {exchangeWorkEventInquiry} from '../backend/work-event-intake.mjs';
const appSecret='synthetic-expiry-test-shopify-secret-at-least-32',secret='separate-synthetic-gateway-secret-at-least-32';let now=1794744000000,calls=0;
const p=new URLSearchParams({shop:'jill-work.myshopify.com',timestamp:String(now/1000),path_prefix:'/apps/jill-custom-order'});p.set('signature',createHmac('sha256',appSecret).update([...p].map(([k,v])=>k+'='+v).sort().join('')).digest('hex'));
const request=new Request('https://synthetic.invalid/?'+p,{method:'POST'});
const result=await exchangeWorkEventInquiry({enabled:true,action:'submit',request,appSecret,secret,claimTtlMs:60000,now:()=>now,rateLimit:async()=>{now+=301000;return true;},transport:async()=>{calls++;throw Error('expired proxy reached transport');}});
assert.equal(result.state,'unavailable');assert.equal(calls,0);console.log('PASS expired guest app-proxy authentication after asynchronous rate limiting denies before source transport.');
