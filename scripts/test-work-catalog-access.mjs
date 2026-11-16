import assert from 'node:assert/strict';
import {handleWorkCatalogRead,WORK_CATALOG_QUERY} from '../services/jill-order-desk/work-catalog-read.mjs';
import {JILL_WORK_MERCHANT_SHOP as SHOP,JILL_WORK_MERCHANT_CLIENT_ID as CLIENT} from '../backend/jill-merchant-auth.mjs';
const scopes='read_products,read_inventory,read_locations';
const authority=()=>({shop:SHOP,environment:'WORK',app_client_id:CLIENT,owner_staff_id:'123',policy_version:1});
const sessionFor=(id=123,owner=true)=>({shop:SHOP,isOnline:true,expires:new Date(Date.now()+3600000),onlineAccessInfo:{associated_user:{id,account_owner:owner},associated_user_scope:scopes}});
const product=n=>({id:'gid://shopify/Product/'+n,title:'Synthetic page '+n,status:'ACTIVE',handle:'synthetic-'+n,vendor:'JILL',productType:'Fixture',totalInventory:null,variants:{nodes:[],pageInfo:{hasNextPage:false}}});
let current=authority(),grant=null,session=sessionFor(),hook=async()=>{},reads=0,phase='json';
const db={prepare(sql){return {bind(){return this;},async first(){return sql.includes('jill_merchant_authority')?current:grant;}};}};
const authenticate={async admin(){return {session,admin:{async graphql(query,{variables}){
 reads++;assert(!/\bmutation\b/.test(query));if(phase==='graphql')await hook();
 const key=query.includes('productVariants(')?'productVariants':query.includes('collections(')?'collections':query.includes('locations(')?'locations':'products';
 const nodes=key==='products'?[product(variables.after?'21':'1')]:key==='collections'?[{id:'gid://shopify/Collection/1',title:'Fixture'}]:key==='locations'?[{id:'gid://shopify/Location/1',name:'Fixture',isActive:true}]:[];
 return {ok:true,async json(){if(phase==='json')await hook();return {data:{shop:{myshopifyDomain:SHOP,currencyCode:'USD'},[key]:{nodes,pageInfo:{hasNextPage:!variables.after,endCursor:'page-2'}}}};}};
 }}};}};
const call=(suffix='',enabled=true)=>handleWorkCatalogRead({request:new Request('https://synthetic.invalid/app/catalog'+suffix),authenticate,db,enabled});
const reset=()=>{current=authority();grant=null;session=sessionFor();hook=async()=>{};phase='json';};
let response=await call();assert.equal(response.status,200);assert.equal((await response.json()).records[0].id,'gid://shopify/Product/1');
response=await call('?view=products&after=page-2&q=Synthetic');assert.equal(response.status,200);assert.equal((await response.json()).records[0].id,'gid://shopify/Product/21');
// Preserve existing policy: none of the staff roles silently gains Catalog.
for(const role of ['administrator','order_manager','production','viewer'])for(const active of [0,1]){
 reset();session=sessionFor(456,false);grant={shop:SHOP,staff_id:'456',role,active,capabilities_json:'["catalog.read","inventory.read","locations.read"]'};
 const before=reads;response=await call();assert.equal(response.status,403);assert.equal(reads,before);
}
// An Owner grant row is not the root Owner authority; revoking a staff grant
// neither creates nor removes the independently verified shop-owner identity.
reset();grant={shop:SHOP,staff_id:'123',role:'viewer',active:0,capabilities_json:'[]'};assert.equal((await call()).status,200);
for(const view of ['products','collections','inventory','locations'])for(const timing of ['graphql','json'])for(const change of ['revoked','expired','scope_removed','owner_removed','principal_changed','authority_unavailable']){
 reset();phase=timing;hook=async()=>{
  if(change==='revoked')current={...current,owner_staff_id:'999'};
  if(change==='expired')session.expires=new Date(Date.now()-1);
  if(change==='scope_removed')session.onlineAccessInfo.associated_user_scope='';
  if(change==='owner_removed')session.onlineAccessInfo.associated_user.account_owner=false;
  if(change==='principal_changed'){current={...current,owner_staff_id:'456'};session.onlineAccessInfo.associated_user.id=456;}
  if(change==='authority_unavailable')current=null;
 };
 response=await call('?view='+view);assert.equal(response.status,403,view+'/'+timing+'/'+change);assert.deepEqual(await response.json(),{state:'access_denied',view});assert.match(response.headers.get('cache-control'),/no-store/);
}
reset();const before=reads;assert.equal((await call('',false)).status,200);assert.equal(reads,before,'OFF makes no Shopify read');
assert(WORK_CATALOG_QUERY.includes('after: $after, query: $search'));
console.log('PASS M7 Catalog access: Owner with required scopes; all active/revoked staff roles denied under current policy; revoked/expired/scope/owner/principal/authority changes during Shopify and JSON waits withhold every feed, no records leaked, OFF zero provider calls. Page-two/search transport preserved. Mock SDK only.');
