import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require=createRequire(new URL('../services/jill-order-desk/app-home/package.json',import.meta.url));
const {build}=require('esbuild');
const {chromium}=require(process.env.JILL_PLAYWRIGHT_MODULE||'playwright');
const assets=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../services/jill-order-desk/app-home/',import.meta.url)),loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client';
    import {createMemoryRouter,RouterProvider} from 'react-router';
    import Rewards from './app/routes/app.rewards.tsx';
    const member='gid://shopify/Customer/123';
    const entries=[];
    const attempts=[];
    const commands=new Map();
    window.bulkAttempts=[];
    window.holdReview=false;
    window.unconfirmRecord=false;
    window.recordSizes=[];
    window.applySizes=[];
    const router=createMemoryRouter([{
      path:'/app/rewards',
      loader:({request})=>{
        const params=new URL(request.url).searchParams;
        if(params.has('denial'))return {code:'access_denied',readDenial:params.get('denial')};
        if(params.get('view')==='activity')return {code:'activity_ready',view:'activity',
          filter:params.get('status')||'all',entries:entries.filter(x=>params.get('status')!=='applied'||x.applied_at)};
        if(params.has('member'))return {code:'ready',member,title:'Fixture member',entries:[...entries],editing:true,
          applying:true,can_write:true,current_balance:25,
          profile:params.get('view')==='profile'?{tags:['Early access'],orders:[],moreOrders:false,
            coupons:[{code:'FIXTURE-5',status:'used',points:10,expiresAt:'2026-11-26T00:00:00.000Z'}]}:undefined,
          latest_revision:entries[0]?.revision??0};
        const cursor=params.get('after');
        const members=params.get('q')==='Fixture'
          ?Array.from({length:6},(_,index)=>{
            const id=300+(cursor?6:0)+index;
            return {id:'gid://shopify/Customer/'+id,displayName:'Member '+id,balance:10};
          }):[{id:member,displayName:'Fixture member',balance:25}];
        return {code:'lookup',can_write:true,applying:true,directory:{members,cursor,next:cursor?null:'page-2',query:params.get('q')||''}};
      },
      action:async({request})=>{
        const command=await request.json();
        if(command.preview_member_ids){
          if(window.holdReview){
            window.holdReview=false;
            await new Promise(resolve=>{window.finishReview=resolve;});
          }
          return {code:'members_ready',members:command.preview_member_ids.map(id=>({
            member_id:id,title:'Member '+id.split('/').at(-1),balance:10,
            expected_revision:0,verified:true,
          }))};
        }
        if(command.bulk_commands){
          window.bulkAttempts.push(command.bulk_commands);
          if(window.unconfirmRecord){window.unconfirmRecord=false;return {code:'unconfirmed'};}
          window.recordSizes.push(command.bulk_commands.length);
          return {code:'batch_complete',results:command.bulk_commands.map(entry=>{
            commands.set(entry.operation_id,entry);
            return {operation_id:entry.operation_id,code:'recorded'};
          })};
        }
        if(command.apply_operation_ids){
          window.applySizes.push(command.apply_operation_ids.length);
          return {code:'batch_complete',results:command.apply_operation_ids.map(id=>{
            if(!commands.has(id))throw Error('unknown bulk operation');
            return {operation_id:id,code:'applied'};
          })};
        }
        if(command.apply_operation_id){
          if(command.apply_operation_id!==entries[0]?.operation_id)throw Error('wrong adjustment');
          entries[0].applied_at='2026-11-27T15:00:00.000Z';
          entries[0].balance_after=25;
          return {code:'applied'};
        }
        if(command.reverses){
          if(command.reverses!==entries[0]?.operation_id||command.delta!==7||command.expected_revision!==1)
            throw Error('wrong compensating adjustment');
          entries[0].has_reversal=1;
          const receipt={...command,revision:2,created_at_ms:1800000000000};
          entries.unshift(receipt);
          return {code:'recorded',receipt};
        }
        attempts.push(command);
        if(attempts.length===1)return {code:'unconfirmed'};
        if(JSON.stringify(attempts[0])!==JSON.stringify(command))throw Error('not an exact retry');
        const receipt={...command,revision:1,created_at_ms:1800000000000};
        entries.unshift(receipt);
        return {code:'already_recorded',receipt};
      },
      Component:Rewards,
    }],{initialEntries:['/app/rewards']});
    window.rewardRouter=router;
    createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
  `},bundle:true,write:false,outdir:'unused',jsx:'automatic',
  plugins:[{name:'isolate-server',setup(plugin){
    plugin.onResolve({filter:/^\.\.\/shopify\.server$/},()=>({path:'shopify',namespace:'fixture'}));
    plugin.onResolve({filter:/work-reward-wallet-transport\.mjs$/},()=>({path:'wallet',namespace:'fixture'}));
    plugin.onLoad({filter:/.*/,namespace:'fixture'},args=>({
      contents:'export const '+(args.path==='wallet'?'applyWorkRewardWallet':'workShopify')+
        '=()=>{throw Error("Synthetic browser only");};',
    }));
  }}],
});
// The directory, preview form and fetchers are the actual Rewards route.
async function checkBulkSelection(page){
  const button=name=>page.getByRole('button',{name,exact:true});
  const member=id=>page.getByLabel('Select Member '+id,{exact:true});
  const review=()=>button('Review 1 selected members').click();
  const record=button('Record 1 adjustments');
  const reviewed=()=>record.waitFor();
  await member(300).check();
  await review();
  await reviewed();
  await member(301).check();
  await member(300).uncheck();
  assert.equal(await record.count(),0,'Editing the directory must invalidate the ready review');
  await review();
  await reviewed();
  await button('Clear selection').click();
  assert.equal(await record.count(),0,'Clearing must invalidate the ready review');

  await member(300).check();
  await page.evaluate(()=>{window.holdReview=true;});
  await review();
  await page.waitForFunction(()=>typeof window.finishReview==='function');
  await button('Clear selection').click();
  await member(301).check();
  await page.evaluate(()=>window.finishReview());
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(
    b=>b.textContent==='Review 1 selected members'&&!b.disabled));
  assert.equal(await record.count(),0,'A late response must not restore A after B is selected');
  assert.deepEqual(await page.evaluate(()=>window.bulkAttempts),[]);

  await review();
  await reviewed();
  await page.getByLabel('Points per member').fill('5');
  await page.getByLabel('Bulk adjustment reason').fill('Synthetic membership review');
  await page.evaluate(()=>{window.unconfirmRecord=true;});
  await record.click();
  const retry=button('Retry original journal operations (1)');
  await retry.waitFor();
  await button('Clear selection').click();
  await member(300).check();
  await retry.click();
  await page.getByText('1 of 1 journaled · 0 applied',{exact:true}).waitFor();
  const attempts=await page.evaluate(()=>window.bulkAttempts);
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[0].map(row=>row.member_id),['gid://shopify/Customer/301']);
  assert.ok(attempts[0][0].operation_id);
  assert.deepEqual(attempts[1],attempts[0],'An uncertain submission retries the same command and operation ID');
}
const selectionOnly=process.argv.includes('--bulk-selection');
const browser=await chromium.launch({executablePath:process.env.JILL_CHROMIUM_EXECUTABLE});
try{
  const cases=[390,1440].flatMap(width=>selectionOnly?[{width,bulkSelection:true}]:
    [{width,bulkSelection:true},{width,bulkSelection:false}]);
  for(const {width,bulkSelection} of cases){
    const page=await browser.newPage({viewport:{width,height:850}});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('http://work-qa.local/',route=>route.fulfill({
      contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div>',
    }));
    await page.goto('http://work-qa.local/');
    await page.addStyleTag({content:assets.outputFiles.find(file=>file.path.endsWith('.css')).text});
    // Deterministic operation IDs let the fixture run outside a secure domain.
    await page.evaluate(()=>{
      let next=0;
      crypto.randomUUID=()=> '11111111-2222-4333-8444-'+String(++next).padStart(12,'0');
    });
    await page.addScriptTag({content:assets.outputFiles.find(file=>file.path.endsWith('.js')).text});
    assert.deepEqual(errors,[]);
    if(bulkSelection){
      await page.getByLabel('Search members').fill('Fixture');
      await page.getByRole('button',{name:'Search'}).click();
      await checkBulkSelection(page);
      assert.deepEqual(errors,[]);
      await page.close();
      continue;
    }
    await page.getByRole('link',{name:'Fixture member'}).click();
    await page.getByRole('heading',{name:'Fixture member'}).waitFor();
    await page.getByText('Current Shopify points balance 25 points').waitFor();
    await page.getByRole('link',{name:'Customer profile'}).click();
    await page.getByText('FIXTURE-5').waitFor();
    await page.getByText('Early access',{exact:true}).waitFor();
    await page.getByRole('link',{name:'Adjustments',exact:true}).click();
    await page.getByLabel('Action').selectOption('deduct');
    await page.getByLabel('Points',{exact:true}).fill('7');
    await page.getByLabel('Reason').fill('Fixture service correction');
    await page.getByRole('button',{name:'Record intent'}).click();
    await page.getByRole('button',{name:'Retry original submission'}).click();
    await page.getByText('-7 points proposed').waitFor();
    await page.getByRole('button',{name:'Apply to wallet'}).click();
    await page.getByText('Balance after adjustment 25 points').waitFor();
    await page.getByRole('button',{name:'Reverse adjustment #1'}).click();
    await page.getByLabel('Reversal reason').fill('Fixture compensating decision');
    await page.getByRole('button',{name:'Record reversal'}).click();
    await page.getByText('+7 points proposed').waitFor();
    await page.getByText('Reversal recorded').waitFor();
    await page.getByRole('link',{name:'Adjustment activity'}).click();
    await page.getByLabel('Status').selectOption('applied');
    await page.getByRole('button',{name:'Filter'}).click();
    await page.getByText('-7 points',{exact:true}).waitFor();
    await page.getByRole('link',{name:'Members',exact:true}).click();
    await page.getByLabel('Search members').fill('Fixture');
    await page.getByRole('button',{name:'Search'}).click();
    for(let id=300;id<306;id++)await page.getByLabel('Select Member '+id,{exact:true}).check();
    await page.getByRole('link',{name:'Next page'}).click();
    for(let id=306;id<312;id++)await page.getByLabel('Select Member '+id,{exact:true}).check();
    await page.getByRole('button',{name:'Review 12 selected members'}).click();
    await page.getByText('12 verified members selected. 0 unavailable.').waitFor();
    await page.getByLabel('Bulk action').selectOption('grant');
    await page.getByLabel('Points per member').fill('5');
    await page.getByLabel('Bulk adjustment reason').fill('Fixture member bonus');
    await page.getByRole('button',{name:'Record 12 adjustments'}).click();
    await page.getByText('12 of 12 journaled · 0 applied',{exact:true}).waitFor();
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Apply or retry 12 journaled adjustments'}).click();
    await page.getByText('12 of 12 journaled · 12 applied',{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>[window.recordSizes,window.applySizes]),[[10,2],[10,2]]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    await page.evaluate(()=>window.rewardRouter.navigate('/app/rewards?denial=insufficient_shopify_permissions'));
    await page.locator('s-banner[heading="Shopify customer access is missing"]').waitFor();
    await page.getByText(/Rewards needs Customers access/).waitFor();
    assert.equal(await page.getByRole('link',{name:'Open HQ Settings'}).getAttribute('href'),'/app/access');
    assert.equal(await page.getByRole('link',{name:'Members',exact:true}).getAttribute('aria-current'),'page');
    assert.equal(await page.getByLabel('Search members').count(),0);
    await page.close();
  }
  console.log(selectionOnly?'PASS mounted Rewards directory at 390 and 1440 px: selection edits, Clear, late review and exact retry.':'PASS HQ Rewards at 390 and 1440 px: current balance, single adjustment/reversal, automatic 10+2 record and apply chunks.');
}finally{
  await browser.close();
}
