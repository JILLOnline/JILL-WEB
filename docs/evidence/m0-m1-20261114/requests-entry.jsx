// SOURCE inspection only: real App shell + Requests + portal/detail components.
// Synthetic memory-router loaders; no SDK/auth/provider/write adapters mounted.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createMemoryRouter,RouterProvider,Outlet} from 'react-router';
import App from '../../../services/jill-order-desk/app-home/app/routes/app';
import Requests from '../../../services/jill-order-desk/app-home/app/routes/app.requests';
const mode=new URLSearchParams(location.search).get('state')||'ready';
const id='jill:synthetic-request-000001';
const record={submission_id:id,revision:1,customer_status:'reviewing',internal_status:'needs_quote',submitted_at:'2026-11-12T23:30:00Z',updated_at:'2026-11-12T23:30:00Z',date_needed:'2026-11-20',fulfillment:'pickup',item_count:1};
const model={state:['access_denied','source_unavailable','source_not_connected'].includes(mode)?mode:'ready',requestsConnected:true,readOnly:true,controlsEnabled:false,verifiedRole:'owner',records:mode==='empty'?[]:[record]};
if(model.state!=='ready')model.records=[];
const detail={state:'ready',detail:{submission_id:id,revision:1,submitted_at:record.submitted_at,customer:{name:'SYNTHETIC QA — NOT A CUSTOMER',email:'',phone:'',preferred_contact:'My JILL'},planning:{date_needed:record.date_needed,fulfillment:'Local pickup',address:{city:'Jacksonville',state:'FL',postal_code:'',country_code:'US'},attributes:[]},items:[],request_attributes:[],reference_ids:[],attachment_state:'unresolved'}};
const denyWrite=()=>{throw Error('SOURCE_FIXTURE_WRITES_PROHIBITED');};
const router=createMemoryRouter([{path:'/app',loader:()=>({apiKey:'SYNTHETIC_NO_SDK'}),Component:App,children:[{path:'requests',id:'routes/app.requests.layout',loader:()=>model,Component:Outlet,children:[{index:true,Component:Requests},{path:'archive',loader:()=>({ok:false,code:'feature_disabled',enabled:false}),action:denyWrite},{path:'command',action:denyWrite},{path:'search',action:denyWrite},{path:':id',loader:async()=>{if(mode==='loading')await new Promise(r=>setTimeout(r,60000));return mode==='detail-error'?{state:'source_unavailable'}:detail;}}]}]}],{initialEntries:['/app/requests']});
createRoot(document.getElementById('root')).render(<RouterProvider router={router}/>);
