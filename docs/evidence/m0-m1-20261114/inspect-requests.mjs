// Run from repository root. Requires local-only Playwright in node_modules/.jill-visual-tools.
// No writes to providers: static loopback GETs only, memory-router action traps.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const dir=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(dir,'../../..');
const require=createRequire(path.join(root,'services/jill-order-desk/app-home/package.json'));
const {build}=require('esbuild');
const {chromium}=await import(path.join(root,'node_modules/.jill-visual-tools/node_modules/playwright/index.mjs'));
const out=path.join(root,'node_modules/.jill-visual-tools/rendered');fs.mkdirSync(out,{recursive:true});
await build({entryPoints:[path.join(dir,'requests-entry.jsx')],bundle:true,format:'esm',platform:'browser',jsx:'automatic',outdir:out,entryNames:'requests',plugins:[{name:'no-provider-sdk',setup(b){
 b.onResolve({filter:/^@shopify\/shopify-app-react-router\/react$/},()=>({path:'provider',namespace:'synthetic'}));
 b.onResolve({filter:/^@shopify\/shopify-app-react-router\/server$/},()=>({path:'boundary',namespace:'synthetic'}));
 b.onResolve({filter:/shopify\.server$/},()=>({path:'server',namespace:'synthetic'}));
 b.onResolve({filter:/backend\/jill-merchant-auth\.mjs$/},()=>({path:'identity',namespace:'synthetic'}));
 b.onLoad({filter:/.*/,namespace:'synthetic'},a=>({contents:a.path==='provider'?'export function AppProvider({children}){return children}':a.path==='boundary'?'export const boundary={error:()=>null,headers:()=>({})}':a.path==='identity'?'export const JILL_WORK_MERCHANT_CLIENT_ID="SYNTHETIC"':'export function workShopify(){throw Error("NO_AUTH_ADAPTER")}'}));
}}]});
const hostCss='body{margin:0;padding:16px;background:#f7f5f8}s-page,s-section,s-banner{display:block}';
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><title>Actual Requests SOURCE inspection</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/requests.css"><style>${hostCss}</style><p>SOURCE ONLY · SYNTHETIC DATA · NO SHOPIFY SDK/AUTH/WRITES</p><div id="root"></div><script type="module" src="/requests.js"></script></html>`;
const server=http.createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405).end();return;}
 const name=new URL(req.url,'http://localhost').pathname;
 if(name==='/requests.js'||name==='/requests.css'){res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':'text/css');res.end(fs.readFileSync(path.join(out,name.slice(1))));}
 else if(name==='/'){res.setHeader('Content-Type','text/html');res.end(html);}
 else res.writeHead(404).end();
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const shots=path.join(dir,'screenshots');fs.mkdirSync(shots,{recursive:true});
const report={evidence:'SOURCE: actual route/shell/components, synthetic memory-router data, SDK provider omitted; custom elements have host display:block, no Shopify Admin chrome or Polaris shadow rendering',browser:browser.version(),cases:[],externalRequests:[],writeRequests:[],pageErrors:[]};
try{
 for(const [width,coarse] of [[390,false],[768,false],[1440,false],[390,true],[768,true]]){
  const context=await browser.newContext({viewport:{width,height:1200},hasTouch:coarse,reducedMotion:'reduce'});
  await context.route('**/*',route=>{const r=route.request();if(r.method()!=='GET'){report.writeRequests.push(r.url());return route.abort();}if(!r.url().startsWith(origin+'/')){report.externalRequests.push(r.url());return route.abort();}return route.continue();});
  const page=await context.newPage();page.on('pageerror',e=>report.pageErrors.push(e.message));
  const prefix=`requests-${width}${coarse?'-coarse':''}`;
  const capture=async name=>{const file=`${prefix}-${name}.png`;await page.screenshot({path:path.join(shots,file),fullPage:true});return file;};
  const overflow=()=>page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth}));
  const stageOverlap=()=>page.evaluate(()=>{
   const stage=document.querySelector('.jill-inbox__row-trigger .jill-inbox__cell--stage'),action=document.querySelector('.jill-actions__direct-buttons');
   const a=stage.getBoundingClientRect(),b=action.getBoundingClientRect();
   return {stage:{left:a.left,right:a.right,top:a.top,bottom:a.bottom},actions:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},intersectionWidth:Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),intersectionHeight:Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))};
  });
  const dimensions=selector=>page.locator(selector).evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return {text:n.textContent.trim(),width:r.width,height:r.height,fontSize:s.fontSize,whiteSpace:s.whiteSpace,clipped:n.scrollWidth>n.clientWidth+1}}));
  await page.goto(origin);await page.locator('.jill-inbox__customer-name').waitFor();
  const row=page.locator('.jill-inbox__row-trigger').first();const message=page.getByRole('button',{name:'Message customer',exact:true});const status=page.getByRole('button',{name:'Update status',exact:true});
  const result={width,coarse,collapsed:await capture('collapsed'),collapsedOverflow:await overflow(),actions:await dimensions('.jill-actions__direct-buttons button')};
  assert.equal(await page.getByRole('navigation',{name:'JILL HQ navigation'}).locator('a').count(),6);
  // Reach the row through real Tab navigation from the preceding focusable control.
  const preceding=page.getByRole('combobox').last();await preceding.focus();let tabs=0;while(tabs++<20){await page.keyboard.press('Tab');if(await row.evaluate(n=>n===document.activeElement))break;}
  assert.ok(tabs<=20,'Row must be keyboard reachable');
  result.rowFocus=await row.evaluate(n=>({focusVisible:n.matches(':focus-visible'),outline:getComputedStyle(n).outlineStyle,outlineWidth:getComputedStyle(n).outlineWidth}));
  await page.keyboard.press('Enter');assert.equal(await row.getAttribute('aria-expanded'),'true');
  result.expanded=await capture('expanded');result.expandedOverflow=await overflow();
  await page.keyboard.press('Space');assert.equal(await row.getAttribute('aria-expanded'),'false');
  await message.focus();await page.keyboard.press('Enter');assert.equal(await message.getAttribute('aria-expanded'),'true');
  const editor=page.getByRole('region',{name:'Request action editor'});await editor.waitFor();
  result.message=await capture('message');result.messageOverflow=await overflow();result.messageStageOverlap=await stageOverlap();
  assert.equal(await editor.locator('textarea').isDisabled(),true);assert.equal(await editor.getByRole('button',{name:'Send',exact:true}).isDisabled(),true);
  result.messageDisabled=true;result.messageAriaControls=await message.getAttribute('aria-controls');
  result.messageFocus=await message.evaluate(n=>({focusVisible:n.matches(':focus-visible'),outline:getComputedStyle(n).outlineStyle}));
  await page.keyboard.press('Enter');assert.equal(await message.getAttribute('aria-expanded'),'false');assert.equal(await editor.count(),0);
  await status.focus();await page.keyboard.press('Enter');assert.equal(await status.getAttribute('aria-expanded'),'true');await editor.waitFor();
  result.status=await capture('status');result.statusOverflow=await overflow();result.statusStageOverlap=await stageOverlap();
  result.disabledFields=await editor.locator('input,select,textarea,button').evaluateAll(ns=>ns.every(n=>n.disabled));assert.equal(result.disabledFields,true);
  result.statusFields=await dimensions('.jill-inbox__editor-panel select,.jill-inbox__editor-panel textarea,.jill-inbox__editor-panel button');
  await page.keyboard.press('Enter');assert.equal(await status.getAttribute('aria-expanded'),'false');
  result.disclosureTargets=await dimensions('.jill-inbox__row-trigger,.jill-inbox__row-end');
  if(coarse){
   await row.tap();assert.equal(await row.getAttribute('aria-expanded'),'true');await row.tap();assert.equal(await row.getAttribute('aria-expanded'),'false');
   await message.tap();assert.equal(await message.getAttribute('aria-expanded'),'true');await message.tap();assert.equal(await message.getAttribute('aria-expanded'),'false');
   await status.tap();assert.equal(await status.getAttribute('aria-expanded'),'true');await status.tap();assert.equal(await status.getAttribute('aria-expanded'),'false');
   result.touchInteractions=true;
  }
  report.cases.push(result);
  if(!coarse)for(const state of ['access_denied','source_unavailable','source_not_connected','empty','loading','detail-error']){
   await page.goto(origin+'/?state='+state);await page.locator('.jill-inbox').waitFor();
   if(['loading','detail-error'].includes(state)){
    await page.locator('.jill-inbox__row-trigger').first().click();
    await page.getByText(state==='loading'?'Loading order details…':'Full request details are temporarily unavailable. No unverified information is shown.',{exact:true}).waitFor();
   }
   const snapshot={width,state,screenshot:await capture(state),overflow:await overflow()};
   if(['access_denied','source_unavailable','source_not_connected'].includes(state))assert.equal(await page.locator('.jill-inbox__card').count(),0);
   report.cases.push(snapshot);
  }
  await context.close();
 }
 assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.writeRequests,[]);assert.deepEqual(report.pageErrors,[]);
}finally{
 fs.writeFileSync(path.join(dir,'visual-results.json'),JSON.stringify(report,null,2));await browser.close();await new Promise(r=>server.close(r));
}
console.log(JSON.stringify({cases:report.cases.length,externalRequests:report.externalRequests.length,writeRequests:report.writeRequests.length,pageErrors:report.pageErrors.length},null,2));
