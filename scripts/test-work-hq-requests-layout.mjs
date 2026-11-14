// Actual Requests layout regression. Run from repository root with optional
// before/after evidence label; both labels enforce the SAME geometry assertions.
// Requires local-only Playwright in node_modules/.jill-visual-tools.
// No writes to providers: static loopback GETs only, memory-router action traps.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const phase=process.argv[2]||'after';
assert.ok(['before','after','chevron'].includes(phase),'Only evidence labels before/after/chevron are supported');
const fixtureDir=path.join(root,'docs/evidence/m0-m1-20261114');
const dir=phase==='chevron'?path.join(root,'docs/evidence/m1-chevron-target-20261114'):path.join(root,'docs/evidence/m1-requests-layout-20261114',phase);
fs.mkdirSync(dir,{recursive:true});
const require=createRequire(path.join(root,'services/jill-order-desk/app-home/package.json'));
const {build}=require('esbuild');
const {chromium}=await import(path.join(root,'node_modules/.jill-visual-tools/node_modules/playwright/index.mjs'));
const out=path.join(root,'node_modules/.jill-visual-tools/rendered');fs.mkdirSync(out,{recursive:true});
await build({entryPoints:[path.join(fixtureDir,'requests-entry.jsx')],bundle:true,format:'esm',platform:'browser',jsx:'automatic',outdir:out,entryNames:'requests',plugins:[{name:'no-provider-sdk',setup(b){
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
const shots=path.join(dir,'screenshots');if(phase!=='chevron')fs.mkdirSync(shots,{recursive:true});
const violations=[];
const report={evidence:'SOURCE: actual route/shell/components, synthetic memory-router data, SDK provider omitted; custom elements have host display:block, no Shopify Admin chrome or Polaris shadow rendering',browser:browser.version(),cases:[],externalRequests:[],writeRequests:[],pageErrors:[]};
try{
 for(const [width,coarse] of [[390,false],[768,false],[1440,false],[390,true],[768,true]]){
  const context=await browser.newContext({viewport:{width,height:1200},hasTouch:coarse,reducedMotion:'reduce'});
  await context.route('**/*',route=>{const r=route.request();if(r.method()!=='GET'){report.writeRequests.push(r.url());return route.abort();}if(!r.url().startsWith(origin+'/')){report.externalRequests.push(r.url());return route.abort();}return route.continue();});
  const page=await context.newPage();page.on('pageerror',e=>report.pageErrors.push(e.message));
  const prefix=`requests-${width}${coarse?'-coarse':''}`;
  const capture=async name=>{if(phase==='chevron')return null;const file=`${prefix}-${name}.png`;await page.screenshot({path:path.join(shots,file),fullPage:true});return file;};
  const overflow=()=>page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth}));
  const stageOverlap=()=>page.evaluate(()=>{
   const stage=document.querySelector('.jill-inbox__row-trigger .jill-inbox__cell--stage'),action=document.querySelector('.jill-actions__direct-buttons');
   const a=stage.getBoundingClientRect(),b=action.getBoundingClientRect();
   return {stage:{left:a.left,right:a.right,top:a.top,bottom:a.bottom},actions:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},intersectionWidth:Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),intersectionHeight:Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))};
  });
  const layout=()=>page.evaluate(()=>{
   const box=n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
   const stage=document.querySelector('.jill-inbox__row-trigger .jill-inbox__cell--stage');
   const cell=document.querySelector('.jill-inbox__cell--actions');
   const group=document.querySelector('.jill-actions--direct');
   const row=document.querySelector('.jill-inbox__row');
   const a=box(stage);
   return {stage:a,actionCell:box(cell),group:box(group),groupFlex:getComputedStyle(group).flex,
    groupMinWidth:getComputedStyle(group).minWidth,gridTracks:getComputedStyle(row).gridTemplateColumns,
    buttons:[...document.querySelectorAll('.jill-actions__direct-buttons button')].map(n=>{
     const b=box(n),style=getComputedStyle(n);
     return {...b,text:n.textContent.trim(),clipped:n.scrollWidth>n.clientWidth,
      fontSize:style.fontSize,whiteSpace:style.whiteSpace,
      intersectionWidth:Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),
      intersectionHeight:Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))};
    }),overflow:document.documentElement.scrollWidth>innerWidth};
  });
  const verifyChevron=async name=>{
   const target=page.locator('.jill-inbox__row-end');
   const hit=await target.evaluate(n=>{
    const r=n.getBoundingClientRect(),p=getComputedStyle(n,'::before');
    const width=parseFloat(p.width),height=parseFloat(p.height);
    const left=r.left+r.width/2-width/2,top=r.top+r.height/2-height/2;
    const points=[[left+1,top+height/2],[left+width-1,top+height/2],
     [left+width/2,top+1],[left+width/2,top+height-1],
     [left+1,top+1],[left+width-1,top+height-1]];
    const boxes=[...document.querySelectorAll('.jill-actions__direct-buttons button,.jill-inbox__row-trigger')].map(b=>b.getBoundingClientRect());
    return {width,height,visibleWidth:r.width,visibleHeight:r.height,points,
     pointsOwned:points.every(([x,y])=>n.contains(document.elementFromPoint(x,y))),
     intersectsNeighbor:boxes.some(b=>Math.min(left+width,b.right)>Math.max(left,b.left)&&Math.min(top+height,b.bottom)>Math.max(top,b.top))};
   });
   assert.equal(hit.width,44);assert.equal(hit.height,44);
   assert.equal(hit.visibleWidth,32,'Painted button width must remain unchanged');
   assert.equal(hit.visibleHeight,coarse||width<=760?44:38,'Painted button height must remain unchanged');
   assert.equal(hit.pointsOwned,true,`Chevron edge hit testing at ${width}/${name}`);
   assert.equal(hit.intersectsNeighbor,false,`Chevron must not steal neighboring hits at ${width}/${name}`);
   // Tap outside the original 32px button on both sides; events must still
   // invoke its existing disclosure handler, then restore the original state.
   const original=await target.getAttribute('aria-expanded');
   for(const [x,y] of name==='collapsed'?hit.points.slice(0,2):[]){
    if(coarse)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    assert.equal(await target.getAttribute('aria-expanded'),original==='true'?'false':'true');
    await target.click();assert.equal(await target.getAttribute('aria-expanded'),original);
   }
   return hit;
  };
  const verifyLayout=async name=>{
   const measured=await layout();
   for(const button of measured.buttons){
    if(button.intersectionWidth>0.01&&button.intersectionHeight>0.01)violations.push({width,coarse,state:name,button:button.text,problem:'stage_action_overlap',widthPx:button.intersectionWidth,heightPx:button.intersectionHeight});
    if(button.clipped)violations.push({width,coarse,state:name,problem:'clipped_action_label'});
    if(button.height<(coarse||width<=760?44:40)||button.width<44)violations.push({width,coarse,state:name,problem:'direct_action_target_too_small'});
    if(button.fontSize!=='12px'||button.whiteSpace!=='nowrap')violations.push({width,coarse,state:name,problem:'selected_action_styling_changed'});
   }
   if(phase==='chevron')measured.chevron=await verifyChevron(name);
   if(measured.overflow)violations.push({width,coarse,state:name,problem:'horizontal_overflow'});
   return measured;
  };
  const dimensions=selector=>page.locator(selector).evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return {text:n.textContent.trim(),width:r.width,height:r.height,fontSize:s.fontSize,whiteSpace:s.whiteSpace,clipped:n.scrollWidth>n.clientWidth+1}}));
  await page.goto(origin);await page.locator('.jill-inbox__customer-name').waitFor();
  const row=page.locator('.jill-inbox__row-trigger').first();const message=page.getByRole('button',{name:'Message customer',exact:true});const status=page.getByRole('button',{name:'Update status',exact:true});
  const result={width,coarse,collapsed:await capture('collapsed'),collapsedOverflow:await overflow(),collapsedLayout:await verifyLayout('collapsed'),actions:await dimensions('.jill-actions__direct-buttons button')};
  assert.equal(await page.getByRole('navigation',{name:'JILL HQ navigation'}).locator('a').count(),6);
  // Reach the row through real Tab navigation from the preceding focusable control.
  const preceding=page.getByRole('combobox').last();await preceding.focus();let tabs=0;while(tabs++<20){await page.keyboard.press('Tab');if(await row.evaluate(n=>n===document.activeElement))break;}
  assert.ok(tabs<=20,'Row must be keyboard reachable');
  result.rowFocus=await row.evaluate(n=>({focusVisible:n.matches(':focus-visible'),outline:getComputedStyle(n).outlineStyle,outlineWidth:getComputedStyle(n).outlineWidth}));
  await page.keyboard.press('Enter');assert.equal(await row.getAttribute('aria-expanded'),'true');
  assert.equal(result.rowFocus.focusVisible,true);assert.equal(result.rowFocus.outline,'solid');assert.ok(parseFloat(result.rowFocus.outlineWidth)>0);
  result.expanded=await capture('expanded');result.expandedOverflow=await overflow();result.expandedLayout=await verifyLayout('expanded');
  await row.focus();await page.keyboard.press('Space');assert.equal(await row.getAttribute('aria-expanded'),'false');
  await page.keyboard.press('Tab');assert.equal(await message.evaluate(n=>n===document.activeElement),true,'Message action follows row in Tab order');await page.keyboard.press('Enter');assert.equal(await message.getAttribute('aria-expanded'),'true');
  const editor=page.getByRole('region',{name:'Request action editor'});await editor.waitFor();
  result.message=await capture('message');result.messageOverflow=await overflow();result.messageStageOverlap=await stageOverlap();result.messageLayout=await verifyLayout('message');
  assert.equal(await editor.locator('textarea').isDisabled(),true);assert.equal(await editor.getByRole('button',{name:'Send',exact:true}).isDisabled(),true);
  result.messageDisabled=true;result.messageAriaControls=await message.getAttribute('aria-controls');
  result.messageFocus=await message.evaluate(n=>({focusVisible:n.matches(':focus-visible'),outline:getComputedStyle(n).outlineStyle}));
  assert.equal(result.messageFocus.focusVisible,true);assert.equal(result.messageFocus.outline,'solid');
  assert.equal(await editor.getAttribute('id'),null);assert.equal(await page.locator('#'+result.messageAriaControls).locator('.jill-inbox__editor-panel').count(),1,'Editor must be in the row portal slot');
  await page.keyboard.press('Enter');assert.equal(await message.getAttribute('aria-expanded'),'false');assert.equal(await editor.count(),0);
  await page.keyboard.press('Tab');assert.equal(await status.evaluate(n=>n===document.activeElement),true,'Status action follows Message in Tab order');await page.keyboard.press('Enter');assert.equal(await status.getAttribute('aria-expanded'),'true');await editor.waitFor();
  result.status=await capture('status');result.statusOverflow=await overflow();result.statusStageOverlap=await stageOverlap();result.statusLayout=await verifyLayout('status');
  result.statusFocus=await status.evaluate(n=>({focusVisible:n.matches(':focus-visible'),outline:getComputedStyle(n).outlineStyle}));assert.equal(result.statusFocus.focusVisible,true);assert.equal(result.statusFocus.outline,'solid');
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
  if(!coarse&&phase!=='chevron')for(const state of ['access_denied','source_unavailable','source_not_connected','empty','loading','detail-error']){
   await page.goto(origin+'/?state='+state);await page.locator('.jill-inbox').waitFor();
   if(['loading','detail-error'].includes(state)){
    await page.locator('.jill-inbox__row-trigger').first().click();
    await page.getByText(state==='loading'?'Loading order details…':'Full request details are temporarily unavailable. No unverified information is shown.',{exact:true}).waitFor();
   }
   const snapshot={width,state,screenshot:await capture(state),overflow:await overflow()};assert.equal(snapshot.overflow.overflow,false);
   if(['access_denied','source_unavailable','source_not_connected'].includes(state))assert.equal(await page.locator('.jill-inbox__card').count(),0);
   report.cases.push(snapshot);
  }
  await context.close();
 }
 assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.writeRequests,[]);assert.deepEqual(report.pageErrors,[]);
}finally{
 report.geometryViolations=violations;fs.writeFileSync(path.join(dir,'visual-results.json'),JSON.stringify(report,null,2)+'\n');await browser.close();await new Promise(r=>server.close(r));
}
assert.deepEqual(violations,[],'Actual Stage/action geometry and selected styling must remain valid');
console.log(JSON.stringify({cases:report.cases.length,externalRequests:report.externalRequests.length,writeRequests:report.writeRequests.length,pageErrors:report.pageErrors.length},null,2));
