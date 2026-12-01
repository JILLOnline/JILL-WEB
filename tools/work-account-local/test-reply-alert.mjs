// Mount the staged Shopify Dashboard; synthetic signed reads only.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {parseHTML} from 'linkedom';
import {fileURLToPath} from 'node:url';
import {CUSTOMER_ACCOUNT_API} from '../../shared/customer-account-api.mjs';
import {WORK_CUSTOM_ORDER_ACCOUNT_URL} from '../../shared/customer-custom-orders.mjs';

const {window,document}=parseHTML('<html><body></body></html>');
const nav=new EventTarget();
nav.currentEntry={url:'extension://'};
nav.navigate=url=>{
  nav.currentEntry={url};
  nav.dispatchEvent(new Event('currententrychange'));
};
Object.assign(globalThis,{document,window,HTMLElement:window.HTMLElement,navigation:nav});
let owner='A',enabled=true,holdNext=null,heldResponse=null;
const token=()=>owner?'fixture-session-'+owner.repeat(40):null;
globalThis.shopify={sessionToken:{get:async()=>token()}};
const id=n=>'jill:00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function order(n,events){
  const at='2026-11-01T12:00:00Z';
  const timeline=events.map((e,i)=>({kind:'status',author:'system',status:'received',
    occurred_at:at,note:'',revision:i+1,...e}));
  return {submission_id:id(n),summary:{items:[{title:'Request '+n,quantity:1}],date_needed:'',fulfillment:''},
    timeline_version:2,status:timeline.at(-1).status,revision:events.length,updated_at:at,timeline};
}
const published={kind:'merchant_message',author:'jill',public_reply:true,reply_lifecycle:'published'};
const ordersA=[
  order(1,[{...published,public_reply:undefined,note:'Legacy status note'}]),
  order(2,[{note:'Tracking milestone'},{...published,note:'First eligible reply'},
    {...published,note:'Second eligible reply'},{kind:'customer_reply',author:'customer',note:'Customer response'}]),
  order(3,[{...published,reply_lifecycle:'withdrawn',note:'Withdrawn fixture'}]),
  order(4,[{...published,reply_lifecycle:undefined,note:'Lifecycle unknown'}]),
  order(5,[{...published,kind:'status',note:'Status only'}]),
  order(6,[{...published,kind:'customer_reply',author:'customer',note:'Customer only'}]),
  order(7,[{...published,note:'   '}]),
];
let signedReads=0;
globalThis.fetch=async(url,options)=>{
  if(url===CUSTOMER_ACCOUNT_API)return owner?Response.json({data:{customer:{id:'gid://shopify/Customer/'+(owner==='A'?1:2)}}}):new Response(null,{status:401});
  assert.equal(url,WORK_CUSTOM_ORDER_ACCOUNT_URL);
  assert.equal(options.body,'');
  assert.equal(options.headers.Authorization,'Bearer '+token());
  signedReads++;
  const result=Response.json({version:1,operation:'custom_order.account.list.result',ok:true,
    in_app_reply_alerts_enabled:enabled,orders:owner==='A'?ordersA:[order(8,[{}])]});
  if(holdNext){
    heldResponse=result;
    const held=holdNext;holdNext=null;await held;
  }
  return result;
};
const {outputFiles}=await build({stdin:{contents:`
  export {default as dashboard} from './src/Dashboard.jsx';
  export {render} from 'preact';`,
  resolveDir:fileURLToPath(new URL('../../extensions/jill-account-dashboard/',import.meta.url))},
  write:false,platform:'node',format:'esm',bundle:true,jsx:'automatic',jsxImportSource:'preact'});
const {dashboard,render}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const buttons=label=>[...document.querySelectorAll('s-button')].filter(b=>b.textContent.trim()===label);
const until=async fn=>{
  for(let n=0;n<150;n++){if(fn())return;await new Promise(r=>setTimeout(r,10));}
  assert.ok(fn(),'Timed out: '+fn);
};
const body=()=>document.body.textContent;
const route='extension://messages?conversation='+encodeURIComponent(id(2));
try{
  await dashboard();
  await until(()=>buttons('View reply').length===1);
  assert.equal(signedReads,1);
  assert.doesNotMatch(body(),/eligible reply|customer response|status note|unread|delivered/i);
  buttons('View reply')[0].click();
  await until(()=>body().includes('Second eligible reply'));
  assert.equal(nav.currentEntry.url,route);
  assert.ok(signedReads>=2);
  assert.ok(body().indexOf('First eligible reply')<body().indexOf('Customer response'));
  assert.ok(body().indexOf('Customer response')<body().indexOf('Send message'));
  assert.doesNotMatch(body(),/Legacy status note/);
  buttons('Custom Orders')[0].click();
  await until(()=>body().includes('Tracking milestone'));
  const history=[...document.querySelectorAll('s-heading')].filter(h=>h.textContent==='Tracking history')
    .map(h=>h.parentElement.parentElement).find(el=>el.textContent.includes('Tracking milestone'));
  assert.ok(history);
  assert.doesNotMatch(history.textContent,/eligible reply|Customer response/);
  assert.doesNotMatch(body(),/Withdrawn fixture/);
  const card=history.parentElement;
  assert.ok(card.textContent.indexOf('Conversation')<card.textContent.indexOf('Second eligible reply'));
  assert.ok(card.textContent.indexOf('Customer response')<card.textContent.indexOf('Send message'));
  enabled=false;
  for(const gate of [false,undefined,'true']){
    enabled=gate;
    const previous=signedReads;
    nav.navigate('extension://');
    await until(()=>signedReads>previous);
    await new Promise(r=>setTimeout(r,30));
    assert.equal(buttons('View reply').length,0);
  }
  enabled=true;
  let release;
  holdNext=new Promise(resolve=>{release=resolve;});
  nav.navigate(route);
  await until(()=>heldResponse);
  owner='B';
  nav.navigate(route);
  await until(()=>body().includes('unavailable for this account'));
  release();
  await new Promise(r=>setTimeout(r,40));
  assert.doesNotMatch(body(),/eligible reply|Request 8|Send message/);
  nav.navigate('extension://messages?conversation=bad&conversation='+encodeURIComponent(id(8)));
  await until(()=>body().includes('unavailable for this account'));
  nav.navigate('extension://');
  const before=signedReads;
  await until(()=>signedReads>before);
  assert.equal(buttons('View reply').length,0);
  owner=null;
  nav.navigate(route);
  await until(()=>body().includes("couldn't verify your messages"));
  assert.doesNotMatch(body(),/eligible reply|View reply|Send message/);
  render(null,document.body);
  nav.currentEntry={url:'extension://'};
  await dashboard();
  await until(()=>body().includes("couldn't load your account"));
  assert.equal(buttons('View reply').length,0);
  console.log('Dashboard mounted: owned exact target, stale/other/guest denial, notification and lifecycle gates, one alert per thread, v9 tracking/conversation/composer split.');
}finally{render(null,document.body);}
