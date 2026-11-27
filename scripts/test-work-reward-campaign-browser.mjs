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
    const distributions=[];
    const router=createMemoryRouter([{path:'/app/rewards/campaigns',
      loader:({request})=>{
        const audience=campaigns.get(new URL(request.url).searchParams.get('audience'));
        return {code:'ready',campaigns:[...campaigns.values()],now:Date.parse('2026-12-02T00:00:00Z'),
          distributionEnabled:true,audience,distributions,
          directory:audience?{members:[{id:'gid://shopify/Customer/123',displayName:'Fixture member'}]}:undefined};
      },
      action:async({request})=>{
        const command=await request.json();
        if(command.distribution){
          const row=command.distribution;
          distributions.push({...row,points:campaigns.get(row.campaign_id).definition.points_per_member});
          return {code:'queued'};
        }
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
    await page.getByLabel('Distribution status').selectOption('scheduled');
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
    assert.equal(await page.getByLabel('Distribution status').inputValue(),'draft');
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByText('Holiday points copy',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Edit',exact:true}).first().click();
    await page.getByLabel('Campaign name').fill('Holiday points preview');
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByText('Holiday points preview',{exact:true}).waitFor();
    const active=page.getByRole('listitem').filter({hasText:'Holiday points preview'});
    await active.getByRole('link',{name:'Select audience'}).click();
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Queue points for Fixture member'}).click();
    await page.getByText('Queued in the wallet adjustment journal.').waitFor();
    await page.getByText('Pending wallet application',{exact:false}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS campaign UI at 390 and 1440 px: create, schedule, preview, duplicate, edit and queue a selected member.');
}finally{
  await browser.close();
}
