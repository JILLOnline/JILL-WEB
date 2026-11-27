import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const require=createRequire(new URL('../services/jill-order-desk/app-home/package.json',import.meta.url));
const {build}=require('esbuild');
const {chromium}=require(process.env.JILL_PLAYWRIGHT_MODULE||'playwright');
const assets=await build({
  stdin:{resolveDir:new URL('../services/jill-order-desk/app-home/',import.meta.url).pathname,loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client';
    import {createMemoryRouter,RouterProvider} from 'react-router';
    import Rewards from './app/routes/app.rewards.tsx';
    const member='gid://shopify/Customer/123';
    const entries=[];
    const attempts=[];
    const router=createMemoryRouter([{
      path:'/app/rewards',
      loader:({request})=>new URL(request.url).searchParams.has('member')
        ?{code:'ready',member,title:'Fixture member',entries:[...entries],editing:true,applying:true,
          can_write:true,latest_revision:entries[0]?.revision??0}
        :{code:'lookup'},
      action:async({request})=>{
        const command=await request.json();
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
const browser=await chromium.launch({executablePath:process.env.JILL_CHROMIUM_EXECUTABLE});
try{
  for(const width of [390,1440]){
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
    await page.getByLabel('Shopify customer ID').fill('123');
    await page.getByRole('button',{name:'Open member'}).click();
    await page.getByRole('heading',{name:'Fixture member'}).waitFor();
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
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS WORK HQ Rewards lookup, exact retry, applied deduction and balance receipt at 390 and 1440 px.');
}finally{
  await browser.close();
}
