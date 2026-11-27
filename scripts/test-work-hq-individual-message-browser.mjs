import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const app=fileURLToPath(new URL('../services/jill-order-desk/app-home/',import.meta.url));
const {build}=createRequire(resolve(app,'package.json'))('esbuild');
const {chromium}=createRequire(import.meta.url)(process.env.JILL_PLAYWRIGHT_MODULE||'playwright');
const {outputFiles}=await build({
  stdin:{contents:`
    import {createRoot} from 'react-dom/client';
    import './app/visuals/styles/screens/hq-messages.css';
    import {WorkMessageOrganization} from './app/components/WorkMessageOrganization';
    const at='2026-11-27T00:00:00Z';
    createRoot(document.querySelector('#root')).render(<section className="jill-messages">
      <WorkMessageOrganization submissionId="jill:fixture:message-conversation" threadRevision={5}
        items={[{id:'2',author:'jill',text:'Merchant text',at},
          {id:'5',author:'customer',text:'Customer text',at}]}
        states={[{submission_id:'jill:fixture:message-conversation:5',folder:'follow_up',
          is_removed:false,is_trashed:true,management_revision:3}]} onChanged={()=>{}}/>
    </section>);`,resolveDir:app,loader:'tsx'},
  bundle:true,write:false,outfile:'messages.js',jsx:'automatic',logLevel:'silent',
  plugins:[{name:'fixture-router',setup(plugin){
    plugin.onResolve({filter:/^react-router$/},()=>({path:'router',namespace:'fixture'}));
    plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`
      export const useFetcher=()=>({state:'idle',submit(body,options){window.submitted={body,options};}});
    `,resolveDir:app}));
  }}],
});
const browser=await chromium.launch({executablePath:process.env.JILL_CHROMIUM_EXECUTABLE});
try{
  for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:900}});
    page.setDefaultTimeout(5000);
    await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><script>window.crypto.randomUUID=()=>"12345678-aaaa-4bbb-8ccc-123456789099"</script><div id="root"></div>');
    await page.addStyleTag({content:outputFiles.find(file=>file.path.endsWith('.css')).text});
    await page.addScriptTag({content:outputFiles.find(file=>file.path.endsWith('.js')).text});
    assert.equal(await page.getByText('Customer text').count(),0);
    if(width===390){
      await page.getByLabel('Message folder').selectOption('trash');
      assert.equal(await page.getByText('Merchant text').count(),0);
      await page.getByLabel('Action for message version 5').selectOption('restore_trash');
    }else{
      await page.getByLabel('Select message version 2').focus();
      await page.keyboard.press('Space');
      assert.equal(await page.getByText('1 selected',{exact:true}).count(),1);
      await page.getByLabel('Action for selected messages').selectOption('move_follow_up');
      await page.getByRole('button',{name:'Apply to selected'}).click();
    }
    const payload=await page.evaluate(()=>window.submitted);
    assert.ok(payload.options.action.startsWith('/app/requests/thread?submission_id='));
    assert.equal(payload.body.operations.length,1);
    assert.equal(payload.body.operations[0].action,width===390?'restore_trash':'move_follow_up');
    assert.equal(payload.body.operations[0].source_revision,5);
    assert.equal(payload.body.operations[0].management_revision,width===390?3:0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    await page.close();
  }
  console.log('PASS individual Messages at 390 and 1440 px: folder filtering, keyboard selection, Move and Restore commands, and no page overflow.');
}finally{await browser.close();}
