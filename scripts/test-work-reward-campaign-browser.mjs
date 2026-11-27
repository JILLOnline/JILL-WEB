import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const app=new URL('../services/jill-order-desk/app-home/',import.meta.url);
const require=createRequire(new URL('package.json',app));
const {build}=require('esbuild');
const {chromium}=require(process.env.JILL_PLAYWRIGHT_MODULE||'playwright');
const assets=await build({
  stdin:{resolveDir:app.pathname,loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client';
    import {createMemoryRouter,RouterProvider} from 'react-router';
    import Campaigns from './app/routes/app.rewards.campaigns.tsx';
    const campaigns=new Map();
    const router=createMemoryRouter([{path:'/app/rewards/campaigns',
      loader:()=>({code:'ready',campaigns:[...campaigns.values()],now:Date.parse('2026-11-27T00:00:00Z')}),
      action:async({request})=>{
        const command=await request.json();
        const prior=campaigns.get(command.campaign_id);
        if((prior?.revision??0)!==command.expected_revision)return {code:'stale_revision'};
        campaigns.set(command.campaign_id,{campaign_id:command.campaign_id,
          revision:command.expected_revision+1,definition:command.definition});
        return {code:'saved'};
      },Component:Campaigns}],{initialEntries:['/app/rewards/campaigns']});
    createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
  `},bundle:true,write:false,outdir:'unused',jsx:'automatic',
  plugins:[{name:'isolate-shopify',setup(plugin){
    plugin.onResolve({filter:/^\.\.\/shopify\.server$/},()=>({path:'shopify',namespace:'fixture'}));
    plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({
      contents:'export const workShopify=()=>{throw Error("Synthetic browser only");};',
    }));
  }}],
});
const browser=await chromium.launch({executablePath:process.env.JILL_CHROMIUM_EXECUTABLE});
try{
  for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:850}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('http://work-qa.local/',route=>route.fulfill({
      contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div>',
    }));
    await page.goto('http://work-qa.local/');
    await page.addStyleTag({content:assets.outputFiles.find(file=>file.path.endsWith('.css')).text});
    await page.evaluate(()=>{let id=0;crypto.randomUUID=()=> '00000000-0000-4000-8000-'+String(++id).padStart(12,'0');});
    await page.addScriptTag({content:assets.outputFiles.find(file=>file.path.endsWith('.js')).text});
    await page.getByRole('button',{name:'New campaign'}).click();
    await page.getByLabel('Campaign name').fill('Holiday points');
    await page.getByLabel('Starts (UTC)').fill('2026-12-01T09:00');
    await page.getByLabel('Ends (UTC)').fill('2026-12-03T09:00');
    await page.getByLabel('Required Shopify tag').fill('Early Access');
    await page.getByLabel('Points per member').fill('3');
    await page.getByLabel('Total points budget').fill('20');
    await page.getByLabel('Maximum members').fill('10');
    await page.getByText('Maximum recipients within both limits 6').waitFor();
    await page.getByLabel('Example customer tag').fill('early access');
    await page.getByText('Example matches the tag rule.').waitFor();
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByText('Holiday points',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Duplicate'}).click();
    assert.equal(await page.getByLabel('Campaign name').inputValue(),'Holiday points copy');
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByText('Holiday points copy',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Edit',exact:true}).first().click();
    await page.getByLabel('Campaign name').fill('Holiday points preview');
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByText('Holiday points preview',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS campaign UI at 390 and 1440 px: create, schedule, preview, duplicate and edit.');
}finally{
  await browser.close();
}
