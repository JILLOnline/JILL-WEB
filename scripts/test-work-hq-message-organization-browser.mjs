import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const app=fileURLToPath(new URL('../services/jill-order-desk/app-home/',import.meta.url));
const {build}=createRequire(resolve(app,'package.json'))('esbuild');
const {chromium}=createRequire(import.meta.url)(process.env.JILL_PLAYWRIGHT_MODULE||'playwright');
const router=`
  import React from 'react';
  const record=submission_id=>({submission_id,revision:5,customer_status:'received',
    internal_status:'new',updated_at:'2026-11-26T15:00:00Z',submitted_at:'2026-11-26T15:00:00Z'});
  const active='jill:fixture:active-request';
  const archived='jill:fixture:archived-request';
  const data={state:'ready',conversationEnabled:true,organization:'ready',
    removedIds:null,now:Date.parse('2026-11-27T00:00:00Z'),today:'2026-11-27',
    records:[record(active),record(archived),...(window.multiPage
      ?Array.from({length:9},(_,index)=>record('jill:fixture:conversation-'+index)):[])],
    organizationStates:[{submission_id:archived,is_removed:true,management_revision:3}]};
  export const useLoaderData=()=>data;
  export const useSearchParams=()=>[new URLSearchParams(),()=>{window.opened++;}];
  export const useFetcher=()=>({state:'idle',load(){},submit(body,options){window.submitted={body,options};}});
  export const Link=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
  export const useRevalidator=()=>({state:'idle',revalidate(){}});
`;
const {outputFiles}=await build({
  stdin:{contents:`import React from 'react';
    import {createRoot} from 'react-dom/client';
    import './app/styles/hq-theme.css';
    import Messages from './app/routes/app.messages.tsx';
    createRoot(document.querySelector('#root')).render(React.createElement(Messages));`,
    resolveDir:app,loader:'tsx'},
  bundle:true,write:false,outfile:'messages.js',jsx:'automatic',logLevel:'silent',
  plugins:[{name:'fixture-router',setup(plugin){
    plugin.onResolve({filter:/^react-router$/},()=>({path:'router',namespace:'fixture'}));
    plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:router,resolveDir:app}));
    plugin.onResolve({filter:/shopify\.server|requests-source\.server|work-request-archive-store|work-request-archive\.server|work-google-merchant-read|work-contact-source\.server|app\.requests\.search/},
      ()=>({path:'server',namespace:'server-fixture'}));
    plugin.onLoad({filter:/.*/,namespace:'server-fixture'},()=>({
      contents:`export const workShopify=()=>{};
        export const loadVerifiedMerchantInbox=()=>{};
        export const handleWorkArchiveWrite=()=>{};
        export const readWorkRequestManagementState=()=>{};
        export const readWorkGoogleQaMerchantList=()=>{};
        export const readArchiveOverlay=()=>{};
        export const workRequestDetailSearchEnabled=()=>false;
        export const loadContactTicket=()=>{};
        export const loadUnifiedContactSource=()=>{};
        export const workContactUnifiedEnabled=()=>false;`,
    }));
  }}],
});
const browser=await chromium.launch({executablePath:process.env.JILL_CHROMIUM_EXECUTABLE});
try{
  for(const width of [390,1440]){
    for(const folder of ['inbox','archive',...(width===1440?['matching']:[])]){
      const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390});
      page.setDefaultTimeout(5000);
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/*',request=>request.abort());
      await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><script>window.opened=0;window.crypto.randomUUID=()=>"12345678-aaaa-4bbb-8ccc-123456789099"</script><div id="root" class="jill-workspace"></div>');
      await page.evaluate(multiPage=>{
       window.multiPage=multiPage;
       let count=0;window.crypto.randomUUID=()=>`12345678-aaaa-4bbb-8ccc-${String(++count).padStart(12,'0')}`;
      },folder==='matching');
      await page.addStyleTag({content:outputFiles.find(file=>file.path.endsWith('.css')).text});
      await page.addScriptTag({content:outputFiles.find(file=>file.path.endsWith('.js')).text});
      if(folder==='matching'){
        await page.getByRole('button',{name:'Select all 10 matching request conversations'}).click();
        await page.getByRole('button',{name:'Next page'}).click();
        await page.getByText('10 selected · 8 on other pages',{exact:true}).waitFor();
        await page.getByRole('button',{name:'Archive selected'}).click();
        const operations=await page.evaluate(()=>window.submitted.body.operations);
        assert.equal(operations.length,10);
        assert.equal(new Set(operations.map(row=>row.operation_id)).size,10);
        assert.ok(operations.every(row=>row.action==='remove'&&row.source_revision===5));
        assert.deepEqual(errors,[]);
        await page.close();
        continue;
      }
      if(folder==='archive')await page.getByRole('button',{name:/Archived conversations/}).click();
      const checkbox=page.getByRole('checkbox',{name:/Select conversation #/});
      await checkbox.focus();
      await page.keyboard.press('Space');
      assert.equal(await page.getByText('1 selected',{exact:true}).count(),1);
      assert.equal(await page.evaluate(()=>window.opened),0);
      const restore=folder==='archive';
      await page.getByRole('button',{name:restore?'Restore selected':'Archive selected'}).click();
      const submission=await page.evaluate(()=>window.submitted);
      assert.equal(submission.options.action,'/app/messages');
      const [operation]=submission.body.operations;
      assert.equal(operation.action,restore?'restore':'remove');
      assert.equal(operation.management_revision,restore?3:0);
      assert.equal(operation.source_revision,5);
      assert.ok(operation.submission_id.includes(restore?'archived':'active'));
      assert.ok(operation.operation_id.startsWith('jill:work:thread-archive:'));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log(`PASS HQ Messages ${width}px: keyboard selection, Inbox/Archive filtering, revision-bound Archive/Restore payloads, and no horizontal overflow.`);
  }
}finally{
  await browser.close();
}
