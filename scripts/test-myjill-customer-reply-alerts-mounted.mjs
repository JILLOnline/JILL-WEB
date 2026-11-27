// Real Dashboard module, navigation and signed readers. All transport is fixture-only.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {CUSTOMER_ACCOUNT_API} from '../shared/customer-account-api.mjs';
import {WORK_CUSTOM_ORDER_ACCOUNT_URL} from '../shared/customer-custom-orders.mjs';
import {WORK_CONTACT_ACCOUNT_URL} from '../shared/customer-contact-tickets.mjs';
import {WORK_CONTACT_THREAD_URL} from '../shared/customer-contact-thread.mjs';
const local=createRequire(new URL('../tools/work-account-local/package.json',import.meta.url));
const {document,window}=local('linkedom').parseHTML('<html><body></body></html>');
Object.assign(globalThis,{document,window,HTMLElement:window.HTMLElement});
const folder=fileURLToPath(new URL('../extensions/jill-account-dashboard/',import.meta.url));
const output=folder+'.customer-alert-test-'+randomUUID()+'.mjs';
const origin='https://account.example.invalid';
const navigation=new EventTarget();
navigation.currentEntry={url:origin+'/home'};
navigation.navigate=url=>{
  navigation.currentEntry={url};
  navigation.dispatchEvent(new Event('currententrychange'));
};
globalThis.navigation=navigation;
let account=111;
globalThis.shopify={sessionToken:{get:async()=>'synthetic-session-'+String(account).repeat(12)}};
const id=n=>'jill:00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const ticketId=n=>id(n).replace('jill:','jill:contact:');
const at='2026-11-01T12:00:00.000Z';
function order(n,events){
  const timeline=events.map((fields,index)=>({revision:index+1,kind:'status',author:'system',
    status:'received',occurred_at:at,note:'',...fields}));
  return {submission_id:id(n),status:'received',updated_at:at,timeline_version:2,
    revision:timeline.length,timeline,summary:{items:[{title:'Request '+n,quantity:1}],date_needed:'',fulfillment:''}};
}
const owned=[order(1,[{kind:'merchant_message',author:'jill',note:'A legacy public status note'}]),
  order(2,[{note:'Tracking status detail'},
    {kind:'merchant_message',author:'jill',public_reply:true,note:'Only inside the conversation'},
    {kind:'customer_reply',author:'customer',note:'Latest customer response'}]),
  order(3,[{kind:'status',author:'jill',public_reply:true,note:'Public status only'}])];
const ticket=n=>({ticket_id:ticketId(n),status:'reviewing',reason:'shipping',revision:2,
  created_at:at,updated_at:at,thread_version:1,reply_enabled:false,
  ...(n===2?{last_reply_sequence:1}:{})});
let contactMode=false;
const reads=[];
globalThis.fetch=async(url,options)=>{
  reads.push(url);
  if(url===CUSTOMER_ACCOUNT_API)return account?Response.json({data:{customer:{
    id:'gid://shopify/Customer/'+account,displayName:'Fixture '+account}}}):new Response(null,{status:401});
  assert.equal(options.headers.Authorization,'Bearer '+'synthetic-session-'+String(account).repeat(12));
  if(url===WORK_CUSTOM_ORDER_ACCOUNT_URL){
    assert.equal(options.body,'');
    return Response.json({version:1,operation:'custom_order.account.list.result',ok:true,
      reply_enabled:true,orders:account===111?owned:[order(4,[{}])]});
  }
  assert.equal(contactMode,true,'Contact must be inert through the normal Dashboard entry');
  if(url===WORK_CONTACT_ACCOUNT_URL)return Response.json({version:1,
    operation:'jill.contact.account.list.result',ok:true,shop:'jill-work.myshopify.com',
    tickets:account===111?[ticket(1),ticket(2)]:[]});
  assert.equal(url,WORK_CONTACT_THREAD_URL);
  assert.deepEqual(JSON.parse(options.body),{ticket_id:ticketId(2)});
  assert.equal(account,111);
  return Response.json({version:1,operation:'jill.contact.account.thread.result',ok:true,
    shop:'jill-work.myshopify.com',thread:{ticket_id:ticketId(2),status:'reviewing',revision:2,
      reply_enabled:false,read_receipt_available:false,messages:[{sequence:1,author:'jill',
        message:'Only inside the Contact thread',created_at:at}]}});
};
const buttons=label=>[...document.body.querySelectorAll('s-button')].filter(b=>b.textContent.trim()===label);
const waitFor=async(assertion)=>{
  for(let i=0;i<100;i++){if(assertion())return;await new Promise(r=>setTimeout(r,20));}
  assert.ok(assertion(),'Timed out waiting for '+assertion);
};
try{
  await build({stdin:{contents:`
    export {default as dashboard} from './src/Dashboard.jsx';
    export {default as ContactRequests} from './src/pages/ContactRequests.jsx';
    export {h,render} from 'preact';`,resolveDir:folder},outfile:output,
    bundle:true,platform:'node',format:'esm',jsx:'automatic',jsxImportSource:'preact'});
  const {dashboard,ContactRequests,h,render}=await import(pathToFileURL(output));
  await dashboard();
  await waitFor(()=>buttons('View reply').length===1);
  assert.equal(reads.filter(url=>url===WORK_CUSTOM_ORDER_ACCOUNT_URL).length,1);
  assert.doesNotMatch(document.body.textContent,/Only inside|Latest customer response|legacy public status note|unread/i);
  buttons('View reply')[0].click();
  await waitFor(()=>document.body.textContent.includes('Only inside the conversation'));
  assert.equal(document.body.querySelector('s-select[label="Choose a verified conversation"]').getAttribute('value'),id(2));
  assert.equal(new URL(navigation.currentEntry.url).searchParams.get('conversation'),id(2));
  assert.doesNotMatch(document.body.textContent,/A legacy public status note/);
  const assertHistoryBeforeComposer=()=>{
    const text=document.body.textContent;
    assert.ok(text.indexOf('Only inside the conversation')<text.indexOf('Latest customer response'));
    assert.ok(text.indexOf('Latest customer response')<text.indexOf('Send message'));
    assert.equal(document.body.querySelectorAll('s-text-area').length,1);
  };
  assertHistoryBeforeComposer();
  buttons('Track this request')[0].click();
  await waitFor(()=>[...document.body.querySelectorAll('s-heading')]
    .some(heading=>heading.textContent==='Tracking history'));
  const history=[...document.body.querySelectorAll('s-heading')]
    .find(heading=>heading.textContent==='Tracking history').parentElement.parentElement;
  assert.match(history.textContent,/Tracking status detail/);
  assert.doesNotMatch(history.textContent,/Only inside|Latest customer response/);
  assertHistoryBeforeComposer();
  navigation.navigate(origin+'/registered-hub/messages?conversation='+encodeURIComponent(id(2)));
  await waitFor(()=>document.body.querySelector('s-select[label="Show conversations"]'));
  const filter=document.body.querySelector('s-select[label="Show conversations"]');
  filter.value='finished';
  filter.dispatchEvent(new window.Event('change',{bubbles:true}));
  await waitFor(()=>document.body.textContent.includes('No verified conversations match this filter'));
  navigation.navigate(origin+'/registered-hub/messages?conversation='+encodeURIComponent(id(2)));
  await waitFor(()=>document.body.textContent.includes('Only inside the conversation'));
  assert.equal(document.body.querySelector('s-select[label="Show conversations"]').getAttribute('value'),'all');
  account=222;
  navigation.navigate(origin+'/registered-hub/messages?conversation='+encodeURIComponent(id(2)));
  await waitFor(()=>document.body.textContent.includes('unavailable for this account'));
  assert.doesNotMatch(document.body.textContent,/Only inside|Latest customer response|Request 4/);
  account=null;
  navigation.navigate(origin+'/registered-hub/messages?conversation='+encodeURIComponent(id(2)));
  await waitFor(()=>document.body.textContent.includes("couldn't verify your Shopify account"));
  assert.doesNotMatch(document.body.textContent,/Only inside|View reply/);
  render(null,document.body);
  // Start the actual page from the external link, without prior in-memory selection.
  account=111;
  await dashboard();
  await waitFor(()=>document.body.textContent.includes('Only inside the conversation'));
  assert.equal(document.body.querySelector('s-select[label="Choose a verified conversation"]').getAttribute('value'),id(2));
  navigation.navigate(origin+'/registered-hub/contact-requests?conversation='+encodeURIComponent(ticketId(2)));
  await waitFor(()=>document.body.textContent.includes('Contact Us history is not connected'));
  assert.ok(!reads.includes(WORK_CONTACT_ACCOUNT_URL));
  render(null,document.body);

  // Exercise the gated Contact component with its real list and thread readers.
  // The source gate in AccountHub above stays off.
  contactMode=true;
  const screen=(overview,requestedTicketId=null)=>render(h(ContactRequests,{
    key:String(overview)+String(requestedTicketId),overview,requestedTicketId,enabled:true,
    threadEnabled:true,onNavigate:(route,{ticketId})=>{
      assert.equal(route,'contact-requests');screen(false,ticketId);
    }}),document.body);
  screen(true);
  await waitFor(()=>buttons('View Contact reply').length===1);
  assert.doesNotMatch(document.body.textContent,/Only inside|unread/i);
  buttons('View Contact reply')[0].click();
  await waitFor(()=>document.body.textContent.includes('Only inside the Contact thread'));
  assert.equal(reads.filter(url=>url===WORK_CONTACT_THREAD_URL).length,1);
  assert.ok(!document.body.textContent.includes(ticketId(1)));
  account=222;
  render(null,document.body);
  screen(false,ticketId(2));
  await waitFor(()=>document.body.textContent.includes('unavailable for this account'));
  assert.doesNotMatch(document.body.textContent,/Only inside/);
  assert.equal(reads.filter(url=>url===WORK_CONTACT_THREAD_URL).length,1);
  render(null,document.body);
  console.log('PASS real My JILL Dashboard: signed Home to exact order, direct entry, A/B/guest, Contact hard OFF; gated Contact alert to one owned thread. Fixture-only transport.');
}finally{await unlink(output).catch(()=>{});}
