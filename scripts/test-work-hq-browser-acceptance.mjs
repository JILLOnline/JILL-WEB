import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {join} from 'node:path';
// Chromium and Playwright are isolated QA tooling. The app has no browser runtime dependency.
const browserTools=process.env.JILL_HQ_BROWSER_TOOLS;
if(!browserTools)throw new Error('Set JILL_HQ_BROWSER_TOOLS to a directory with playwright-core installed.');
const {chromium}=createRequire(join(browserTools,'package.json'))('playwright-core');
const executablePath=process.env.JILL_HQ_CHROMIUM;
if(!executablePath)throw new Error('Set JILL_HQ_CHROMIUM to a local Chromium binary.');

const repo=join(import.meta.dirname,'..');
const app=join(repo,'services/jill-order-desk/app-home');
const {build}=createRequire(join(app,'package.json'))('esbuild');
const entry=`
import {createRoot} from "react-dom/client";
import {createBrowserRouter,RouterProvider,Outlet} from "react-router";
import App from "./routes/app.tsx";
import Home from "./routes/app.index.tsx";
import Messages from "./routes/app.messages.tsx";
import Requests from "./routes/app.requests.tsx";
import Detail from "./routes/app.requests.$submissionId.tsx";

const fixed="2026-11-23";
const records=[
 ["00001047","reviewing","needs_quote","2026-11-27","2026-11-22"],
 ["00001048","received","new","2026-12-11","2026-11-23"],
 ["00001043","in_production","assembly","2026-11-21","2026-11-16"],
 ["00001045","on_hold","waiting_customer","2026-11-30","2026-11-17"],
 ["00001044","completed","ready","2026-11-15","2026-11-10"],
 ["00001049","received","new","2026-12-15","2026-11-23"]
].map(([id,customer_status,internal_status,date_needed,day],index)=>({
 submission_id:"fixture-"+id,customer_status,internal_status,date_needed,
 revision:index===0?4:1,submitted_at:day+"T16:50:00Z",updated_at:day+"T18:05:00Z",
 item_count:1,fulfillment:"pickup"
}));
const names=["Maria Reed","James Walker","Emily Hill","Carlos West","Ava Robinson","Sophie Miller"];
const products=["Lavender balloon arch & backdrop","Birthday party favors","Custom soccer piñata","Personalized notepads","Coloring activity kits","Custom crewnecks"];
const detailModel=id=>{
 const i=records.findIndex(item=>item.submission_id===id);
 if(i<0)return {state:"not_found",detail:null};
 const row=records[i];
 return {state:"ready",quoteDraftEnabled:state==="quote",detail:{
 submission_id:id,revision:row.revision,submitted_at:row.submitted_at,
 customer:{name:names[i],email:"preview@example.invalid",phone:"",preferred_contact:"Email"},
 planning:{date_needed:row.date_needed,fulfillment:"pickup",address:{city:"Jacksonville",state:"FL"},attributes:[]},
 items:[{item_id:"fixture-item-one",product_id:"product-one",variant_id:"variant-one",title:products[i],
 quantity:1,collection_ids:[],reference_ids:[],attributes:[],variant_allocations:[],personalization_groups:[]}],
 request_attributes:[],reference_ids:[],attachment_state:"unresolved"}};
};
let threadRevision=4;
let lostCommand=null;
window.releaseFixtureThread=()=>{threadRevision=records[0].revision;};
const timeline=[
 {revision:1,kind:"status",author:"system",occurred_at:"2026-11-21T18:35:00Z",note:"",status:"received"},
 {revision:2,kind:"customer_reply",author:"customer",occurred_at:"2026-11-22T15:14:00Z",note:"Do you have any other colors for the balloon arch? We would love a small backdrop.",status:"reviewing"},
 {revision:3,kind:"merchant_message",author:"jill",occurred_at:"2026-11-22T15:27:00Z",note:"Hi Maria! Lavender and blush are both available. I can update the estimate once you choose your backdrop.",status:"reviewing"},
 {revision:4,kind:"customer_reply",author:"customer",occurred_at:"2026-11-23T14:21:00Z",note:"Lavender is perfect. Could you include the fabric backdrop in the estimate?",status:"reviewing"}
];
const state=new URLSearchParams(location.search).get("fixture")||"ready";
const controlsEnabled=state==="enabled"||state==="quote";
const initialDraft={state:"ready",submission_id:"fixture-00001047",source_revision:4,
 draft_revision:1,estimated_total_cents:5000,
 lines:[{id:"fixture-item-one",quantity:1,unitPrice:"50.00"}],
 fees:{materials:"0.00",labor:"0.00",shipping:"0.00",other:"0.00",discount:"0.00",tax:"0.00"}};
let savedDraft=initialDraft;
let staleDraftRead=false;
window.useStaleFixtureDraft=enabled=>{staleDraftRead=enabled;};
let conversationEnabled=state!=="off";
window.disconnectFixtureConversation=()=>{conversationEnabled=false;};
const model=()=>({state:state==="unavailable"?"source_unavailable":"ready",records,readOnly:!controlsEnabled,controlsEnabled});
const home=()=>{
 const rows=records.filter(row=>row.customer_status!=="completed");
 const summary={state:"ready",rows,today:fixed,detailEnabled:true};
 return {state:state==="denied"?"merchant_setup_required":"staff_verified",role:state==="staff"?"staff":"owner",
  description:"Merchant authorization required.",requestSummary:state==="loading"?new Promise(()=>{}):
  Promise.resolve(state==="unavailable"?{state:"source_unavailable"}:state==="empty"?{...summary,rows:[]}:summary)};
};
const routes=[{path:"/app",Component:App,loader:()=>({apiKey:"synthetic"}),
children:[
 {index:true,Component:Home,loader:home,HydrateFallback:()=>null},
 {path:"messages",Component:Messages,loader:()=>({...model(),removedIds:[],today:fixed,
 now:Date.parse("2026-11-23T19:00:00Z"),conversationEnabled,detailSearchEnabled:true})},
 {path:"requests",id:"routes/app.requests.layout",Component:Outlet,loader:model,children:[
  {index:true,Component:Requests},
  {path:":submissionId",Component:Detail,loader:({params})=>detailModel(params.submissionId)}
 ]},
 {path:"requests/archive",loader:()=>({ok:true,enabled:false,removed_ids:[]})},
 {path:"requests/quote-draft",
  loader:()=>({ok:true,code:"draft_ready",draft:staleDraftRead?initialDraft:savedDraft}),
  action:async({request})=>{
   const payload=await request.json();
   if(payload.expected_draft_revision!==savedDraft.draft_revision)
    return {ok:false,code:"stale_draft_revision"};
   const lines=payload.lines.map(line=>({...line,unitPrice:Number(line.unitPrice).toFixed(2)}));
   savedDraft={...savedDraft,lines,draft_revision:savedDraft.draft_revision+1,
    estimated_total_cents:Math.round(Number(lines[0].unitPrice)*100)};
   return {ok:true,code:"draft_saved",revision:savedDraft.draft_revision};
  }},
 {path:"requests/search",action:async({request})=>{
  const body=await request.formData();
  const q=String(body.get("q")).toLowerCase();
  const matches=records.filter((row,i)=>names[i].toLowerCase().includes(q)).map(row=>row.submission_id);
  return {ok:true,code:"search_page",matches:[...matches,"fixture-UNOWNED1"],scanned:6,total:6,
    tag:body.get("tag"),next_cursor:null,snapshot:"fixture-signed-search"};
 }},
 {path:"requests/command",action:async({request})=>{
  const body=await request.formData();
  if(body.get("public_note")==="Retry please"){
   await new Promise(resolve=>setTimeout(resolve,250));
   return {ok:false,code:"source_unavailable"};
  }
  await new Promise(resolve=>setTimeout(resolve,250));
  if(body.get("public_note")==="Wrong receipt"){
   return {ok:true,revision:5,operation_id:"jill:hq:message:11111111-2222-4333-8444-555555555555",submission_id:body.get("submission_id")};
  }
  const note=body.get("public_note");
  const operation_id=body.get("operation_id");
  const submission_id=body.get("submission_id");
  if(note==="Lost acknowledgment"&&lostCommand){
   if(lostCommand.operation_id!==operation_id||body.get("expected_revision")!=="4")
    return {ok:false,code:"duplicate_test_failed"};
   return lostCommand;
  }
  records[0]={...records[0],revision:5};
  timeline.push({revision:5,kind:"merchant_message",author:"jill",occurred_at:"2026-11-23T18:27:00Z",status:"reviewing",note:String(body.get("public_note"))});
  const receipt={ok:true,revision:5,operation_id,email_status:"queued",submission_id};
  if(note==="Lost acknowledgment"){
   lostCommand=receipt;
   return {ok:false,code:"commit_unconfirmed"};
  }
  return receipt;
 }},
 {path:"requests/thread",loader:({request})=>{
  const id=new URL(request.url).searchParams.get("submission_id");
  const row=records.find(item=>item.submission_id===id);
  if(!row)return {ok:false,code:"not_found"};
  return {ok:true,thread:{submission_id:id,revision:row===records[0]?threadRevision:row.revision,status:row.customer_status,
    updated_at:row.updated_at,timeline_version:2,timeline:row===records[0]?timeline.filter(event=>event.revision<=threadRevision):[timeline[0]]}};
 }}
]}];
createRoot(document.querySelector("#root")).render(<RouterProvider router={createBrowserRouter(routes)}/>);
`;

async function bundle(){
 const result=await build({stdin:{contents:entry,sourcefile:'preview.tsx',resolveDir:join(app,'app'),loader:'tsx'},
  bundle:true,platform:'browser',format:'esm',jsx:'automatic',write:false,outfile:'fixture.js',
  plugins:[{name:'fixture-boundaries',setup(b){
   b.onResolve({filter:/^(?:@shopify\/shopify-app-react-router\/(?:react|server)|.*shopify\.server|.*shopify-host\/app-home-route|.*requests-(?:detail-)?source\.server|.*app\.requests\.(?:archive|search)|.*work-admin-auth-once\.mjs)$/},
    args=>({path:args.path,namespace:'test-adapter'}));
   b.onLoad({filter:/.*/,namespace:'test-adapter'},()=>({contents:`
      export const AppProvider=({children})=>children;
      export const boundary={};
      export const workShopify=()=>{throw new Error("Fixture cannot authenticate")};
      export const loadWorkShopifyAdminRoute=workShopify;
      export const authenticateWorkAdminOnce=workShopify;
      export const loadVerifiedMerchantInbox=workShopify;
      export const readArchiveOverlay=workShopify;
      export const workRequestDetailSearchEnabled=workShopify;
      export const loadAuthorizedWorkRequestDetail=workShopify;`}));
  }}]});
 return Object.fromEntries(result.outputFiles.map(file=>[file.path.split('/').at(-1),file.contents]));
}

const files=await bundle();
const html=`<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>JILL HQ synthetic component QA</title>
<link rel="stylesheet" href="/fixture.css">
<style>body{margin:0;background:#f7f5f9;color:#211525}#root{padding:12px}s-page,s-section{display:block}</style>
<div id="root"></div><script type="module" src="/fixture.js"></script>`;
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 const asset=path.slice(1);
 if(Object.hasOwn(files,asset)){
  res.setHeader('content-type',asset.endsWith('.js')?'text/javascript':'text/css');
  return res.end(files[asset]);
 }
 res.setHeader('content-type','text/html');
 res.end(html);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port;
let browser;
const errors=[];
try{
 browser=await chromium.launch({executablePath,args:process.env.JILL_HQ_CHROMIUM_SINGLE_PROCESS==="1"?
  ['--single-process','--no-zygote']:[]});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(6500);
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{
  if(message.type()==='error'||message.text().includes('Warning: Encountered two children'))errors.push(message.text());
 });
 for(const width of [1440,1024,768,390]){
  await page.setViewportSize({width,height:1000});
  await page.goto(url+'/app');
  await page.getByRole('heading',{name:'Current requests',exact:true}).waitFor();
  await page.getByRole('cell',{name:'Maria Reed'}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Home '+width);
  const upcoming=page.locator('details').filter({hasText:'Upcoming requested dates'});
  await upcoming.locator('summary').click();
  assert.equal(await upcoming.evaluate(el=>el.open),false);
  await page.getByRole('link',{name:/Needs quote/}).click();
  await page.getByRole('button',{name:'Clear dashboard filter'}).waitFor();
  assert.match(page.url(),/focus=quote/);
  assert.equal(await page.locator('.jill-inbox__row-trigger').count(),1);
  await page.locator('.jill-inbox__row-trigger').click();
  assert.equal(await page.locator('.jill-inbox__row-trigger').getAttribute('aria-expanded'),'true');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Requests '+width);
  assert.equal(await page.locator('.jill-inbox__cell--submitted').textContent(),'Nov 22, 2026');
  await page.getByRole('link',{name:'Messages',exact:true}).click();
  const search=page.getByRole('searchbox',{name:'Search conversations'});
  await search.fill("00001047");
  assert.equal(await page.locator('.jill-messages__thread').count(),1);
  if(width===1440){
   await search.fill("Maria Reed");
   assert.equal(await page.locator('.jill-messages__thread').count(),0);
   await page.getByRole('button',{name:'Search details',exact:true}).click();
   await page.getByText('Searched 6 of 6 verified requests.').waitFor();
   assert.equal(await page.locator('.jill-messages__thread').count(),1);
   assert.doesNotMatch(page.url(),/Maria/);
  }
  await search.fill("");
  await page.getByLabel("Sort").selectOption("oldest");
  assert.match(await page.locator('.jill-messages__thread').first().textContent(),/00001044/);
  await page.getByRole('button',{name:/Request #00001047/}).click();
  await page.getByText('Do you have any other colors',{exact:false}).waitFor();
  await page.getByRole('heading',{name:/00001047.*Maria Reed/}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Messages '+width);
  const positions=await page.locator('.jill-messages__bubble').evaluateAll(elements=>
    elements.map(el=>[el.getAttribute('data-author'),el.getBoundingClientRect().left,el.getBoundingClientRect().right]));
  assert.equal(positions[0][0],'customer');
  assert.equal(positions[1][0],'jill');
  assert.ok(positions[1][2]>positions[0][2]);
  if(width===390){
   await page.getByRole('button',{name:'← Conversations'}).click();
   await page.getByRole('heading',{name:'Conversations',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'work-conversations');
  }
  if(width===1440){
   await page.getByLabel('HQ notifications').click();
   await page.getByText(/unread this session/).waitFor();
   const before=Number((await page.getByText(/unread this session/).textContent()).split(' ')[0]);
   await page.getByRole('button',{name:/Mark .* as read/}).first().click();
   assert.equal(Number((await page.getByText(/unread this session/).textContent()).split(' ')[0]),before-1);
   await page.keyboard.press('Escape');
  }
  await page.goto(url+'/app/requests/fixture-00001047');
  await page.getByRole('heading',{name:'Request #00001047',exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Open in Messages →'}).getAttribute('href'),
    '/app/messages?submission_id=fixture-00001047');
  assert.equal(await page.getByRole('region',{name:'Source activity'}).getByRole('listitem').count(),2);
  await page.getByText('Items & personalization',{exact:true}).click();
  const worksheet=page.getByText('Quote worksheet',{exact:true}).locator('..');
  await worksheet.focus();
  await page.keyboard.press('Enter');
  const estimate=page.getByRole('region',{name:'Estimate summary'});
  const price=page.getByRole('textbox',{name:'USD unit price for item 1'});
  assert.equal(await estimate.getByRole('button',{name:'Save Draft',exact:true}).isDisabled(),true);
  assert.equal(await estimate.getByRole('button',{name:'Reload saved draft',exact:true}).isDisabled(),true);
  await price.fill('65.50');
  await page.getByRole('textbox',{name:'Discount in USD'}).fill('5');
  await estimate.getByText('$60.50',{exact:true}).waitFor();
  await worksheet.press('Enter');
  assert.equal(await price.isVisible(),false);
  await worksheet.press('Enter');
  assert.equal(await price.inputValue(),'65.50');
  const pricingBounds=await price.boundingBox();
  const estimateBounds=await estimate.boundingBox();
  if(width>=1024)assert.ok(estimateBounds.x>pricingBounds.x+pricingBounds.width);
  else assert.ok(estimateBounds.y>pricingBounds.y+pricingBounds.height);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Request detail '+width);
  console.log(`PASS ${width}px Home, Requests, Messages and Request Detail; quote totals, collapse, draft gates and no page overflow`);
 }
 await page.setViewportSize({width:1440,height:1000});
 await page.goto(url+'/app/requests/fixture-00001047?fixture=quote');
 const quoteHeading=page.getByText('Quote worksheet',{exact:true});
 await quoteHeading.click();
 const quotePrice=page.getByRole('textbox',{name:'USD unit price for item 1'});
 const saveDraft=page.getByRole('button',{name:'Save Draft',exact:true});
 const reloadDraft=page.getByRole('button',{name:'Reload saved draft',exact:true});
 await page.getByText('Verified draft revision 1 restored.',{exact:true}).waitFor();
 await quotePrice.fill('65.50');
 await saveDraft.click();
 await page.getByText(/Draft revision 2 was acknowledged/).waitFor();
 assert.equal(await saveDraft.isDisabled(),true);
 await page.evaluate(()=>window.useStaleFixtureDraft(true));
 await reloadDraft.click();
 const staleNotice=page.getByText(/The saved draft did not match the expected revision/);
 await staleNotice.waitFor();
 assert.equal(await quotePrice.inputValue(),'65.50');
 await quotePrice.fill('70.00');
 assert.equal(await staleNotice.isVisible(),true);
 assert.equal(await saveDraft.isDisabled(),true);
 await page.evaluate(()=>window.useStaleFixtureDraft(false));
 await reloadDraft.click();
 await page.getByText('Verified draft revision 2 restored.',{exact:true}).waitFor();
 assert.equal(await quotePrice.inputValue(),'65.50');
 await page.getByRole('link',{name:'← Requests'}).click();
 await page.locator('.jill-inbox__row-trigger').first().waitFor();
 await page.goBack();
 await quoteHeading.click();
 await page.getByText('Verified draft revision 2 restored.',{exact:true}).waitFor();
 await quotePrice.fill('75.00');
 await saveDraft.click();
 await page.getByText(/Draft revision 3 was acknowledged/).waitFor();
 await reloadDraft.click();
 await page.getByText('Verified draft revision 3 restored.',{exact:true}).waitFor();
 assert.equal(await quotePrice.inputValue(),'75.00');
 console.log('PASS quote save, stale read refusal, explicit reload, reopen and second save');
 for(const [state,expected] of [["unavailable","Request counts are temporarily unavailable."],["staff","Settings are managed by the store owner."],["denied","Merchant access locked"],["loading","Loading request overview…"],["empty","No active requests in the current feed."]]){
  await page.goto(url+'/app?fixture='+state);
  await page.getByText(expected,{exact:true}).waitFor();
 }
 await page.goto(url+'/app/messages?fixture=off&submission_id=fixture-00001047');
 await page.getByText("Secure conversation history and replies are unavailable.",{exact:true}).waitFor();
 assert.equal(await page.getByRole('textbox',{name:'Message to customer'}).count(),0);
 await page.goto(url+'/app/messages?submission_id=fixture-UNOWNED1');
 await page.getByText("Select a request to open its conversation.",{exact:true}).waitFor();
 await page.goto(url+'/app/messages?fixture=enabled&submission_id=fixture-00001047');
 const field=page.getByRole('textbox',{name:'Message to customer'});
 const send=page.getByRole('button',{name:'Send reply'});
 await field.fill('Retry please');
 await send.click();
 await page.getByRole('button',{name:'Recording…'}).waitFor();
 await page.getByText(/Not confirmed. No success is assumed/).waitFor();
 assert.equal(await page.locator('.jill-messages__bubble').getByText("Retry please").count(),0);
 await field.fill('Wrong receipt');
 await send.click();
 await page.getByText(/Not confirmed. No success is assumed/).waitFor();
 assert.equal(await field.inputValue(),'Wrong receipt');
 assert.equal(await page.getByText(/Saved in My JILL/).count(),0);

 await field.evaluate(element=>{element.dataset.fixtureMounted='yes';});
 await field.fill('Recorded after server response.');
 await send.click();
 assert.equal(await page.locator('.jill-messages__bubble').getByText('Recorded after server response.').count(),0);
 await page.getByText(/The request has a newer revision/).waitFor();
 await page.getByText(/Saved in My JILL. Email queued/).waitFor();
 assert.equal(await field.getAttribute('data-fixture-mounted'),'yes',
  'Keep the composer mounted when the inbox revision advances before thread readback.');
 assert.equal(await send.isDisabled(),true);
 await page.evaluate(()=>window.releaseFixtureThread());
 await page.getByRole('button',{name:'Refresh conversation'}).click();
 await page.locator('.jill-messages__bubble').getByText('Recorded after server response.',{exact:true}).waitFor();
 await field.fill('Ready after verified refresh');
 assert.equal(await send.isEnabled(),true);
 await page.evaluate(()=>window.disconnectFixtureConversation());
 await page.getByRole('button',{name:'Refresh conversation'}).click();
 await page.getByText("Secure conversation history and replies are unavailable.",{exact:true}).waitFor();
 assert.equal(await field.count(),0);
 assert.equal(await page.getByText('Recorded after server response.',{exact:true}).count(),0);
 await page.goto(url+'/app/messages?fixture=enabled&submission_id=fixture-00001047');
 await field.fill('Lost acknowledgment');
 await send.click();
 await page.getByText(/Not confirmed. No success is assumed/).waitFor();
 await page.getByText(/The request has a newer revision/).waitFor();
 await page.evaluate(()=>window.releaseFixtureThread());
 await page.getByRole('button',{name:'Refresh conversation'}).click();
 await page.locator('.jill-messages__bubble').getByText('Lost acknowledgment',{exact:true}).waitFor();
 await send.click();
 await page.getByText(/Saved in My JILL. Email queued/).waitFor();
 assert.equal(await field.inputValue(),'');
 assert.equal(await page.locator('.jill-messages__bubble').getByText('Lost acknowledgment',{exact:true}).count(),1);
 assert.deepEqual(errors,[]);
 console.log('PASS notifications, quote hold, access/availability states, mismatched receipts, original-operation replay, revision recovery and revoked conversation visibility');
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
