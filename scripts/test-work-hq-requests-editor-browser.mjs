// Mount the real Requests route and CSS in isolated Chromium with fixture loaders.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const app=resolve(root,'services/jill-order-desk/app-home');
const require=createRequire(resolve(app,'package.json'));
const {build}=require('esbuild');
const {chromium}=createRequire(import.meta.url)(process.env.JILL_PLAYWRIGHT_MODULE||'playwright');
const router=`
import React from 'react';
const id='jill:fixture:requests-editor';
const id2='jill:fixture:requests-editor-two';
const model={state:'ready',requestsConnected:true,readOnly:false,controlsEnabled:true,
  verifiedRole:'owner',records:[{submission_id:id,revision:1,customer_status:'received',
  internal_status:'new',submitted_at:'2026-11-18T14:53:00Z',updated_at:'2026-11-18T14:53:00Z',
  date_needed:'2026-12-03',fulfillment:'pickup',item_count:1},
  {submission_id:id2,revision:2,customer_status:'reviewing',internal_status:'reviewing',
  submitted_at:'2026-11-19T14:53:00Z',updated_at:'2026-11-19T14:53:00Z',
  date_needed:'2026-12-04',fulfillment:'pickup',item_count:2}]};
const folder='folder:12345678-aaaa-4bbb-8ccc-123456789070';
const fetcher={state:'idle',data:{ok:true,code:'archive_ready',enabled:true,removed_ids:[],states:[],
  folders:[{folder_id:folder,name:'Trade orders',revision:2}]},
  load(){},submit(body,options){window.__submissions.push({body,options});}};
export const Link=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
export const useRouteLoaderData=()=>model;
export const useSearchParams=()=>[new URLSearchParams(),()=>{}];
export const useFetcher=options=>options?.key?.startsWith('work-management-folders:')
  ?{...fetcher,data:undefined}:fetcher;
export const useRevalidator=()=>({state:'idle',revalidate(){throw Error('Unexpected refresh');}});
`;
const {outputFiles}=await build({
  stdin:{contents:`import React from 'react';
    import {createRoot} from 'react-dom/client';
    import './app/visuals/styles/shared/hq-theme.css';
    import Requests from './app/routes/app.requests.tsx';
    createRoot(document.querySelector('#root')).render(React.createElement(Requests));`,
    resolveDir:app,loader:'tsx'},
  bundle:true,write:false,outfile:'requests.js',jsx:'automatic',logLevel:'silent',
  plugins:[{name:'fixture-router',setup(plugin){
    plugin.onResolve({filter:/^react-router$/},()=>({path:'router',namespace:'fixture'}));
    plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:router,resolveDir:app}));
  }}],
});
const browser=await chromium.launch({executablePath:process.env.JILL_CHROMIUM_EXECUTABLE});
try{
  for(const width of [1440,768,390]){
    const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<600});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',request=>request.abort());
    await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><script>window.__submissions=[];window.crypto.randomUUID=()=>"12345678-aaaa-4bbb-8ccc-123456789099"</script><div id="root" class="jill-workspace"></div>');
    await page.addStyleTag({content:outputFiles.find(file=>file.path.endsWith('.css')).text});
    await page.addScriptTag({content:outputFiles.find(file=>file.path.endsWith('.js')).text});
    for(const [action,field] of [['Message customer','Message to customer'],['Update status',null]]){
      const trigger=page.getByRole('button',{name:action,exact:true}).first();
      const editorField=field?page.getByLabel(field,{exact:true}).first():
        page.locator('.jill-actions__body--status select').first();
      await trigger.focus();
      await page.keyboard.press('Enter');
      await editorField.waitFor({state:'visible'});
      const placement=await editorField.evaluate(element=>{
        const slot=element.closest('.jill-inbox__editor-slot');
        if(!slot)return {id:null,aligned:false};
        const rowElement=slot.parentElement;
        const row=rowElement.getBoundingClientRect();
        const padding=getComputedStyle(rowElement);
        const controls=rowElement.querySelector('.jill-actions__direct-buttons').getBoundingClientRect();
        const editor=slot.getBoundingClientRect();
        return {id:slot.id,aligned:
          Math.abs(row.left+parseFloat(padding.paddingLeft)-editor.left)<2&&
          Math.abs(row.right-parseFloat(padding.paddingRight)-editor.right)<2&&
          editor.top>=controls.bottom};
      });
      const controlled=await trigger.getAttribute('aria-controls');
      const initialFocus=await editorField.evaluate(element=>element===document.activeElement);
      await page.keyboard.press('Escape');
      const dismissed=await editorField.count()===0;
      const returned=await trigger.evaluate(element=>element===document.activeElement);
      const expanded=await trigger.getAttribute('aria-expanded');
      console.log(JSON.stringify({width,action,placement,controlled,initialFocus,dismissed,returned,expanded}));
      assert.ok(placement.aligned&&controlled===placement.id,'Expected the full-width controlled row portal');
      assert.ok(initialFocus&&dismissed&&returned&&expanded==='false','Expected keyboard entry, Escape dismissal and focus restoration');
      assert.equal(await page.locator('.jill-inbox__order-details:not([hidden])').count(),0);
    }
    const messageTrigger=page.getByRole('button',{name:'Message customer',exact:true}).first();
    await messageTrigger.click();
    const messageField=page.locator('.jill-inbox__editor-panel textarea').first();
    await messageField.fill('Unsaved fixture draft');
    const rowCheckbox=page.getByRole('checkbox',{name:/Select request #/}).first();
    await rowCheckbox.check();
    assert.equal(await page.getByText('1 request selected',{exact:true}).count(),1);
    assert.equal(await messageField.inputValue(),'Unsaved fixture draft');
    assert.equal(await page.locator('.jill-inbox__order-details:not([hidden])').count(),0);
    await page.evaluate(()=>{window.confirm=()=>true;});
    const trash=width===390;
    if(width===768){
      const editor=page.getByRole('group',{name:'Bulk edit requests'});
      await editor.getByLabel('Internal stage').selectOption('needs_quote');
      await editor.getByRole('button',{name:'Update 1 selected'}).click();
      const submitted=await page.evaluate(()=>window.__submissions.at(-1));
      assert.equal(submitted.options.action,'/app/requests/command');
      const [edit]=submitted.body;
      assert.equal(edit.internal_status,'needs_quote');
      assert.equal(edit.customer_status,edit.current_status);
      assert.equal(edit.expected_revision,'2');
      assert.equal(await messageField.inputValue(),'Unsaved fixture draft');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
      assert.deepEqual(errors,[]);
    }
    const move=width===768;
    if(move){
      await page.getByText('Manage request folders',{exact:true}).click();
      await page.getByLabel('Folder to manage',{exact:true}).selectOption({label:'Trade orders'});
      await page.getByLabel('Folder name',{exact:true}).fill('Wholesale');
      await page.getByRole('button',{name:'Rename folder',exact:true}).click();
      const rename=await page.evaluate(()=>window.__submissions.at(-1));
      assert.equal(rename.options.action,'/app/requests/archive?manage=folder');
      assert.equal(rename.body.expected_revision,2);
      assert.equal(rename.body.name,'Wholesale');
      await page.getByLabel('Move selected to folder',{exact:true}).selectOption({label:'Trade orders'});
    } else await page.getByRole('button',{name:trash?'Move selected to Trash':'Archive selected',exact:true}).click();
    const submitted=await page.evaluate(()=>window.__submissions.at(-1));
    assert.equal(submitted.options.action,'/app/requests/archive');
    assert.equal(submitted.body.operations.length,1);
    assert.equal(submitted.body.operations[0].management_revision,0);
    const action=trash?'trash':move?'move_folder':'remove';
    if(move)assert.equal(submitted.body.operations[0].folder_destination,'folder:12345678-aaaa-4bbb-8ccc-123456789070');
    assert.equal(submitted.body.operations[0].action,action);
    assert.ok(submitted.body.operations[0].operation_id.startsWith('jill:work:archive:'+action+':'));
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-
      document.documentElement.clientWidth);
    assert.ok(overflow<=1,'Expected no horizontal page overflow');
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{
  await browser.close();
}
