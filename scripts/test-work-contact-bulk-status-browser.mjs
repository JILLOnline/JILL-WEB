// Mount the Contact inbox and its CSS with synthetic Router data.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const app=fileURLToPath(new URL('../services/jill-order-desk/app-home/',import.meta.url));
const {build}=createRequire(new URL('package.json',`file://${app}`))('esbuild');
const {chromium}=createRequire(import.meta.url)(process.env.JILL_PLAYWRIGHT_MODULE||'playwright');
const {outputFiles}=await build({
 stdin:{contents:`
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {createMemoryRouter,RouterProvider} from 'react-router';
  import Contact from './app/routes/app.contacts.tsx';
  import './app/styles/hq-theme.css';
  const ids=['jill:contact:11111111-2222-4333-8444-555555555555',
   'jill:contact:22222222-2222-4333-8444-555555555555'];
  const records=ids.map(ticket_id=>({ticket_id,reason:'existing',status:'received',
   revision:1,updated_at_ms:1792800001000}));
  window.submissions=[];
  const router=createMemoryRouter([{
   path:'/app/contacts', Component:Contact,
   loader:()=>({state:'verified',code:'ready',status_enabled:true,records}),
   action:async({request})=>{
    const commands=await request.json();
    window.submissions.push(commands);
    return {results:commands.map((command,index)=>{
     const ok=window.submissions.length>1||index===0;
     if(ok){
      const row=records.find(row=>row.ticket_id===command.ticket_id);
      row.status=command.next_status;row.revision++;
     }
     return {...command,ok,code:ok?'updated':'source_unavailable'};
    })};
   },
  }],{initialEntries:['/app/contacts']});
  createRoot(document.querySelector('#root')).render(React.createElement(RouterProvider,{router}));
 `,resolveDir:app,loader:'tsx'},
 bundle:true,jsx:'automatic',outfile:'contact.js',write:false,
 plugins:[{name:'isolate-server',setup(plugin){
  plugin.onResolve({filter:/^\.\.\/shopify\.server$/},()=>({path:'shopify',namespace:'fixture'}));
  plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const workShopify=()=>{throw Error("Synthetic browser only");};'}));
 }}],
});
const browser=await chromium.launch({executablePath:process.env.JILL_CHROMIUM_EXECUTABLE});
try{
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<600});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>route.abort());
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><div id="root" class="jill-workspace"></div>');
  await page.evaluate(()=>{let sequence=0;crypto.randomUUID=()=>`11111111-2222-4333-8444-${String(++sequence).padStart(12,'0')}`;});
  await page.addStyleTag({content:outputFiles.find(file=>file.path.endsWith('.css')).text});
  await page.addScriptTag({content:outputFiles.find(file=>file.path.endsWith('.js')).text});
  const first=page.getByRole('checkbox').first();
  await first.focus();
  await page.keyboard.press('Space');
  await page.getByText('1 selected on this page',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Select this page'}).click();
  await page.getByRole('button',{name:'Update status (2)'}).click();
  await page.getByText('1 updated of 2. 1 need attention.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('cell',{name:'reviewing',exact:true}).count(),1);
  await page.getByRole('button',{name:'Retry original updates (1)'}).click();
  await page.getByText('1 updated of 1. 0 need attention.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('cell',{name:'reviewing',exact:true}).count(),2);
  const [original,retry]=await page.evaluate(()=>window.submissions);
  assert.equal(original.length,2);
  assert.deepEqual(retry,[original[1]]);
  assert.equal(new Set(original.map(row=>row.operation_id)).size,2);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log(`PASS ${width}px: keyboard selection, bulk status, partial result, exact retry, and no page overflow.`);
  await page.close();
 }
}finally{
 await browser.close();
}
