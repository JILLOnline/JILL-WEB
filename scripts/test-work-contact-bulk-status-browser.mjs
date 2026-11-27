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
  if(window.largeContactFixture)for(let index=0;index<101;index++)
   ids.push('jill:contact:33333333-2222-4333-8444-'+String(index).padStart(12,'0'));
  const records=ids.map(ticket_id=>({ticket_id,reason:'existing',status:'received',
   revision:1,updated_at_ms:1792800001000}));
  const organization=ids.map(submission_id=>({submission_id,folder:'inbox',
   is_removed:false,is_trashed:false,management_revision:0}));
  const folders=[];
  window.submissions=[];
  const router=createMemoryRouter([{
   path:'/app/contacts', Component:Contact,
   loader:({request})=>{
    const params=new URL(request.url).searchParams;
    const placement=params.get('folder')??'inbox';
    const matching=records.filter(record=>{
     const row=organization.find(item=>item.submission_id===record.ticket_id);
     return (row.is_trashed?'trash':row.is_removed?'archive':row.folder)===placement;
    });
    if(params.get('selection')==='matching')return {
     code:'selection_ready',placement,selection:matching.map(row=>({...row,
      management_revision:organization.find(item=>item.submission_id===row.ticket_id).management_revision})),
    };
    const page=Number(params.get('page')??0);
    return {state:'verified',code:'ready',status_enabled:true,records:matching.slice(page*50,page*50+50),
     has_more:matching.length>page*50+50,organization,placement,page,matching_total:matching.length,folders};
   },
   action:async({request})=>{
    const commands=await request.json();
    if(new URL(request.url).searchParams.get('management')==='folder'){
     const existing=folders.find(row=>row.folder_id===commands.folder_id);
     if(existing){existing.name=commands.name;existing.revision++;}
     else folders.push({folder_id:commands.folder_id,name:commands.name,revision:1});
     return {ok:true,code:'folder_saved'};
    }
    if(new URL(request.url).searchParams.get('management')==='organization'){
     window.submissions.push(commands.operations);
     return {results:commands.operations.map(command=>{
      const item=organization.find(row=>row.submission_id===command.submission_id);
      if(command.management_revision!==item.management_revision)return {...command,outcome:'stale'};
      if(command.action==='move_follow_up')item.folder='follow_up';
      if(command.action==='move_folder')item.folder=command.folder_destination;
      if(command.action==='remove')item.is_removed=true;
      if(command.action==='restore')item.is_removed=false;
      if(command.action==='trash')item.is_trashed=true;
      if(command.action==='restore_trash')item.is_trashed=false;
      item.management_revision++;
      return {...command,outcome:'committed'};
     })};
    }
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
 for(const width of [1440,390,768]){
  const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<600});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>route.abort());
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><div id="root" class="jill-workspace"></div>');
  await page.evaluate(large=>{window.largeContactFixture=large;
   let sequence=0;crypto.randomUUID=()=>`11111111-2222-4333-8444-${String(++sequence).padStart(12,'0')}`;
  },width===768);
  await page.addStyleTag({content:outputFiles.find(file=>file.path.endsWith('.css')).text});
  await page.addScriptTag({content:outputFiles.find(file=>file.path.endsWith('.js')).text});
  if(width===768){
   await page.getByRole('button',{name:'Select all 103 matching tickets'}).click();
   await page.getByText('103 selected across matching pages').waitFor();
   await page.getByRole('button',{name:'Move to Follow up',exact:true}).click();
   await page.getByText('103 of 103 tickets updated.').waitFor();
   const submissions=await page.evaluate(()=>window.submissions);
   assert.deepEqual(submissions.map(batch=>batch.length),[50,50,3]);
   assert.equal(new Set(submissions.flat().map(row=>row.operation_id)).size,103);
   assert.deepEqual(errors,[]);
   console.log('PASS 768px: one action moves 103 matching tickets in three automatic batches.');
   await page.close();
   continue;
  }
  const first=page.getByRole('checkbox').first();
  await first.focus();
  await page.keyboard.press('Space');
  await page.getByText('1 selected on this page',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Select all 2 matching tickets'}).click();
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
  await page.evaluate(()=>{window.confirm=()=>true;});
  for(const [folder,action] of [['Inbox','Move to Follow up'],['Follow up','Archive'],
   ['Archive','Move to Trash'],['Trash','Restore from Trash']]){
   await page.getByRole('navigation',{name:'Contact folders'}).getByRole('button',{name:folder,exact:true}).click();
   await page.getByRole('button',{name:'Select all 2 matching tickets',exact:true}).click();
   await page.getByRole('group',{name:'Contact selection and actions'})
    .getByRole('button',{name:action,exact:true}).click();
   await page.getByText('No tickets in this folder.',{exact:true}).waitFor();
  }
  await page.getByRole('navigation',{name:'Contact folders'}).getByRole('button',{name:'Archive',exact:true}).click();
  await page.getByRole('checkbox').nth(1).waitFor();
  assert.equal(await page.getByRole('checkbox').count(),2);
  const organizationCommands=(await page.evaluate(()=>window.submissions)).slice(2);
  assert.deepEqual(organizationCommands.map(batch=>batch[0].management_revision),[0,1,2,3]);
  await page.getByText('Manage Contact folders',{exact:true}).click();
  await page.getByLabel('Folder name',{exact:true}).fill('Wholesale');
  await page.getByRole('button',{name:'Create folder',exact:true}).click();
  await page.getByRole('navigation',{name:'Custom Contact folders'}).getByRole('button',{name:'Wholesale'}).waitFor();
  await page.getByLabel('Folder to manage',{exact:true}).selectOption({label:'Wholesale'});
  await page.getByLabel('Folder name',{exact:true}).fill('Trade contacts');
  await page.getByRole('button',{name:'Rename folder',exact:true}).click();
  const customNav=page.getByRole('navigation',{name:'Custom Contact folders'});
  await customNav.getByRole('button',{name:'Trade contacts'}).waitFor();
  await page.getByRole('button',{name:'Select all 2 matching tickets',exact:true}).click();
  await page.getByRole('button',{name:'Restore from Archive',exact:true}).click();
  await page.getByText('No tickets in this folder.',{exact:true}).waitFor();
  await page.getByRole('navigation',{name:'Contact folders'}).getByRole('button',{name:'Follow up',exact:true}).click();
  await page.getByRole('button',{name:'Select all 2 matching tickets',exact:true}).click();
  await page.getByLabel('Move selected tickets to folder',{exact:true}).selectOption({label:'Trade contacts'});
  await page.getByText('No tickets in this folder.',{exact:true}).waitFor();
  await customNav.getByRole('button',{name:'Trade contacts'}).click();
  await page.getByRole('checkbox').nth(1).waitFor();
  assert.equal(await page.getByRole('checkbox').count(),2);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log(`PASS ${width}px: bulk status with exact retry, Move, Archive, Trash, Restore, and shared Contact folder creation, rename, and move.`);
  await page.close();
 }
}finally{
 await browser.close();
}
