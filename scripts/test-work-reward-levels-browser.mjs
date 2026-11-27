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
    import Levels from './app/routes/app.rewards.levels.tsx';
    let policy={code:'ready',revision:0,levels:[]};
    const route={path:'/app/rewards/levels',loader:()=>policy,Component:Levels,action:async({request})=>{
      const command=await request.json();
      if(policy.revision!==command.expected_revision)throw Error('stale level update');
      policy={...policy,levels:command.levels,revision:policy.revision+1};
      return {code:'saved'};
    }};
    createRoot(document.getElementById('app')).render(<RouterProvider router={createMemoryRouter([route],{
      initialEntries:['/app/rewards/levels'],
    })}/>);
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
    await page.evaluate(()=>{crypto.randomUUID=()=> '00000000-0000-4000-8000-000000000001';});
    await page.addScriptTag({content:assets.outputFiles.find(file=>file.path.endsWith('.js')).text});
    await page.getByRole('button',{name:'Edit Levels'}).click();
    await page.getByLabel('Name',{exact:true}).fill('Member');
    await page.getByRole('button',{name:'Add Level'}).click();
    await page.getByLabel('Name',{exact:true}).nth(1).fill('Gold');
    await page.getByLabel('Minimum lifetime points',{exact:true}).nth(1).fill('60');
    await page.getByLabel('Benefit',{exact:true}).nth(1).fill('Priority booking');
    await page.getByLabel('Example lifetime points').fill('59');
    await page.getByText('Qualifies for Member. 1 more points to Gold.').waitFor();
    await page.getByLabel('Example lifetime points').fill('60');
    await page.getByText('Qualifies for Gold.').waitFor();
    await page.getByRole('button',{name:'Save Levels'}).click();
    await page.getByText('Level configuration saved.').waitFor();
    await page.getByText('Priority booking',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS Level editor and qualification preview at 390 and 1440 px.');
}finally{
  await browser.close();
}
