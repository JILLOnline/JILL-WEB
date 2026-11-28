import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {executeWorkRewardAdjustment,recordWorkRewardAdjustment} from '../services/jill-order-desk/work-reward-adjustment-journal.mjs';
import {verifyWorkRewardProductPrize} from '../services/jill-order-desk/app-home/app/rewards-product-prize.server.ts';
import {handleWorkCustomerGiveaways} from '../backend/work-customer-giveaways.mjs';
import {listWorkRewardGiveaways,readWorkRewardGiveawayEntries,runDueWorkRewardGiveawayDraws,runWorkRewardGiveaway} from '../services/jill-order-desk/work-reward-giveaways.mjs';

const sqlite=new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON');
for(const file of ['0017_work_reward_adjustment_journal.sql','0023_work_reward_giveaways.sql','0024_work_reward_giveaway_publication.sql',
  '0025_work_reward_giveaway_automatic_draw.sql','0027_work_reward_giveaway_claim.sql','0028_work_reward_giveaway_point_awards.sql','0029_work_reward_giveaway_product_receipts.sql']){
  sqlite.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/'+file,import.meta.url),'utf8'));
}
let loseAwardAck=false;
const db={prepare(query){
  const bind=(...args)=>({first:async()=>sqlite.prepare(query).get(...args),run:async()=>{
    sqlite.prepare(query).run(...args);
    if(loseAwardAck&&query.startsWith('INSERT INTO jill_work_reward_giveaway_point_awards')){
      loseAwardAck=false;throw Error('lost response');
    }
  },
    all:async()=>({success:true,results:sqlite.prepare(query).all(...args)})});
  return {...bind(),bind};
}};
let time=1795824000000;
const now=()=>time;
const secret='fixture-work-secret'.repeat(3);
const m1='gid://shopify/Customer/123',m2='gid://shopify/Customer/124';
const token=member=>{
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const second=Math.floor(time/1000);
  const data=encode({alg:'HS256'})+'.'+encode({aud:'f8e1ebdbae84490dc8ea5b133637e6c0',
    sub:member,dest:'jill-work.myshopify.com',iat:second,nbf:second,exp:second+120,jti:'fixture-1'});
  return data+'.'+createHmac('sha256',secret).update(data).digest('base64url');
};
const call=async(member,command,enabled=true,claimsEnabled=false,productReceiptsEnabled=false,pointAwardsEnabled=false)=>{
  const request=new Request('https://work.example/jill-reward-giveaways',{method:'POST',
    headers:{Authorization:'Bearer '+token(member),'Content-Type':'application/json'},body:JSON.stringify(command)});
  return (await handleWorkCustomerGiveaways({request,enabled,claimsEnabled,productReceiptsEnabled,pointAwardsEnabled,db,now,shopifyAppSecret:secret})).json();
};
const id=crypto.randomUUID();
const merchant=(input,publicationEnabled=false)=>runWorkRewardGiveaway({db,input:{id,...input},now,publicationEnabled,
  authorize:async()=>({allowed:true,role:'owner',staffId:'42'})});
const close=time+60000;
assert.equal((await merchant({action:'create',name:'Draw',prize:'Gift',closes_at:close})).code,'created');
assert.equal((await call(m1,{action:'list'},false)).code,'not_connected');
assert.deepEqual((await call(m1,{action:'list'})).giveaways,[]);
assert.equal((await merchant({action:'publish'})).code,'access_denied');
assert.equal((await merchant({action:'publish'},true)).code,'published');
assert.equal((await call(m1,{action:'list'})).giveaways[0].can_enter,true);
assert.equal((await call(m1,{action:'enter',id,member:m2})).code,'invalid_request');
const entry=await call(m1,{action:'enter',id});
assert.equal(entry.code,'entered');
assert.equal(entry.customer_id,m1);
assert.deepEqual(await call(m1,{action:'enter',id}),entry);
assert.equal((await call(m2,{action:'list'})).giveaways[0].entered_at,null);
time=close;
assert.equal((await call(m2,{action:'enter',id})).code,'entry_unavailable');
assert.equal((await merchant({action:'draw'})).code,'drawn');
assert.equal((await call(m1,{action:'claim',id})).code,'claim_unavailable');
assert.equal((await call(m2,{action:'claim',id},true,true)).code,'claim_unavailable');
assert.equal((await call(m1,{action:'list'},true,true)).giveaways[0].can_claim,true);
const claimed=await call(m1,{action:'claim',id},true,true);
assert.equal(claimed.code,'claimed');
assert.deepEqual(await call(m1,{action:'claim',id},true,true),claimed);
const ownerClaim=await readWorkRewardGiveawayEntries({db,giveawayId:id,claimsEnabled:true,
  authorize:async()=>({allowed:true,role:'owner',staffId:'42'})});
assert.equal(ownerClaim.entries[0].claimed_at,close);
assert.equal((await merchant({action:'fulfill',member:m1})).code,'fulfilled');
assert.equal((await call(m1,{action:'list'})).giveaways[0].fulfilled_at,close);
assert.deepEqual(await call(m1,{action:'claim',id},true,true),claimed);
assert.deepEqual((await call(m2,{action:'list'})).giveaways,[]);
const automatic=crypto.randomUUID(),canceled=crypto.randomUUID();
const future=time+60000;
const configure=(id,input,enabled=true)=>runWorkRewardGiveaway({db,input:{...input,id},now,
  automaticDrawEnabled:enabled,publicationEnabled:true,authorize:async()=>({allowed:true,role:'owner',staffId:'42'})});
for(const id of [automatic,canceled]){
  assert.equal((await configure(id,{action:'create',name:'Automatic test',prize:'Gift',closes_at:future})).code,'created');
  assert.equal((await configure(id,{action:'enable_auto_draw'})).code,'automatic_draw_unavailable');
  assert.equal((await configure(id,{action:'publish'})).code,'published');
  assert.equal((await configure(id,{action:'enable_auto_draw'},false)).code,'access_denied');
  assert.equal((await configure(id,{action:'enable_auto_draw'})).code,'automatic_draw_enabled');
  assert.equal((await call(m1,{action:'enter',id})).code,'entered');
}
assert.equal((await configure(canceled,{action:'disable_auto_draw'})).code,'automatic_draw_disabled');
assert.equal((await configure(canceled,{action:'enable_auto_draw'})).code,'automatic_draw_disabled');
assert.equal((await runDueWorkRewardGiveawayDraws({db,enabled:true,now})).examined,0);
time=future;
assert.equal((await runDueWorkRewardGiveawayDraws({db,enabled:false,now})).code,'not_enabled');
assert.equal((await runDueWorkRewardGiveawayDraws({db,enabled:true,now})).examined,1);
assert.equal((await runDueWorkRewardGiveawayDraws({db,enabled:true,now})).examined,0);
const participation=(await call(m1,{action:'list'})).giveaways;
assert.equal(participation.find(row=>row.id===automatic).drawn_at,future);
assert.equal(participation.find(row=>row.id===canceled).drawn_at,null);
assert.deepEqual(await configure(automatic,{action:'draw'}),{code:'drawn',winners:[m1]});
const pointsId=crypto.randomUUID();
const action=(input,pointAwardsEnabled=true)=>runWorkRewardGiveaway({db,now,pointAwardsEnabled,publicationEnabled:true,
  input:{id:pointsId,...input},authorize:async()=>({allowed:true,role:'owner',staffId:'42'})});
const closes=time+60000;
assert.equal((await action({action:'create',name:'Points draw',prize:'12 points',prize_kind:'points',
  prize_reference:'12',closes_at:closes})).code,'created');
assert.equal((await action({action:'publish'})).code,'published');
assert.equal((await call(m1,{action:'enter',id:pointsId})).code,'entered');
time=closes;
assert.equal((await action({action:'draw'})).code,'drawn');
assert.equal((await action({action:'queue_points',member:m1})).code,'claim_required');
assert.equal((await call(m1,{action:'claim',id:pointsId},true,true)).code,'claimed');
assert.equal((await action({action:'queue_points',member:m1},false)).code,'prize_execution_disabled');
loseAwardAck=true;
assert.equal((await action({action:'queue_points',member:m1})).code,'unconfirmed');
const award=await action({action:'queue_points',member:m1});
assert.equal(award.code,'points_queued');
assert.deepEqual(await action({action:'queue_points',member:m1}),award);
assert.equal(sqlite.prepare('SELECT delta FROM jill_work_reward_adjustments WHERE operation_id=?').get(award.operation_id).delta,12);
assert.equal(sqlite.prepare('SELECT count(*) AS count FROM jill_work_reward_adjustments').get().count,1);
const result=await listWorkRewardGiveaways({db,pointAwardsEnabled:true,
  authorize:async()=>({allowed:true,role:'owner',staffId:'42'})});
assert.equal(result.giveaways.find(row=>row.id===pointsId).winners[0].operation_id,award.operation_id);
assert.equal(sqlite.prepare('SELECT count(*) AS count FROM jill_work_reward_adjustment_applications').get().count,0);
const queuedView=(await call(m1,{action:'list'},true,true,false,true)).giveaways.find(row=>row.id===pointsId);
assert.equal(queuedView.points_queued_at,closes);
assert.equal(queuedView.points_applied_at,null);
assert.equal(queuedView.operation_id,undefined);
assert.equal((await call(m2,{action:'list'},true,true,false,true)).giveaways.some(row=>row.id===pointsId),false);
const apply=async enabled=>executeWorkRewardAdjustment({db,enabled,operationId:award.operation_id,
  authorize:async()=>({allowed:true,role:'owner',staffId:'42'}),applyWallet:async entry=>{
    assert.equal(entry.delta,12);
    return {code:'applied',balance_after:22,applied_at:'2026-11-28T15:00:00.000Z'};
  }});
assert.equal((await apply(false)).code,'wallet_not_enabled');
assert.equal((await apply(true)).code,'applied');
assert.equal((await apply(true)).code,'already_applied');
assert.equal((await listWorkRewardGiveaways({db,pointAwardsEnabled:true,
  authorize:async()=>({allowed:true,role:'owner',staffId:'42'})})).giveaways.find(row=>row.id===pointsId)
  .winners[0].applied_at,'2026-11-28T15:00:00.000Z');
const appliedView=(await call(m1,{action:'list'},true,true,false,true)).giveaways.find(row=>row.id===pointsId);
assert.equal(appliedView.points_applied_at,'2026-11-28T15:00:00.000Z');
assert.equal(appliedView.points_reversed_at,null);
const authOwner=async()=>({allowed:true,role:'owner',staffId:'42'});
const reversalId='jill:work:reward:'+crypto.randomUUID();
assert.equal((await recordWorkRewardAdjustment({db,enabled:true,now,authorize:authOwner,verifyMember:async()=>true,
  input:{member_id:m1,operation_id:reversalId,expected_revision:1,delta:-12,reverses:award.operation_id,reason:'Prize reversal'}})).code,'recorded');
assert.equal((await executeWorkRewardAdjustment({db,enabled:true,operationId:reversalId,authorize:authOwner,
  applyWallet:async()=>({code:'applied',balance_after:10,applied_at:'2026-11-28T15:01:00.000Z'})})).code,'applied');
const reversedView=(await call(m1,{action:'list'},true,true,false,true)).giveaways.find(row=>row.id===pointsId);
assert.equal(reversedView.points_reversed_at,'2026-11-28T15:01:00.000Z');
const productId=crypto.randomUUID();
const variant='gid://shopify/ProductVariant/456',order='gid://shopify/Order/789';
const line={quantity:1,currentQuantity:1,variant:{id:variant},discountedUnitPriceAfterAllDiscountsSet:{shopMoney:{amount:'0.00'}}};
const shopify={id:order,processedAt:new Date(time+60000).toISOString(),customer:{id:m1},cancelledAt:null,displayFulfillmentStatus:'FULFILLED',
  lineItems:{nodes:[line],pageInfo:{hasNextPage:false}}};
const admin=model=>({graphql:async()=>Response.json({data:{order:model}})});
const proof={orderId:order,memberId:m1,variantId:variant,notBefore:time};
assert.equal(await verifyWorkRewardProductPrize(admin(shopify),proof),true);
assert.equal(await verifyWorkRewardProductPrize(admin(shopify),{...proof,notBefore:time+60001}),false);
assert.equal(await verifyWorkRewardProductPrize(admin({...shopify,customer:{id:m2}}),proof),false);
assert.equal(await verifyWorkRewardProductPrize(admin({...shopify,cancelledAt:'2026-11-28T00:00:00Z'}),proof),false);
assert.equal(await verifyWorkRewardProductPrize(admin({...shopify,lineItems:{...shopify.lineItems,
  nodes:[{...line,discountedUnitPriceAfterAllDiscountsSet:{shopMoney:{amount:'5.00'}}}]}}),proof),false);
const verify=(input,model=shopify)=>runWorkRewardGiveaway({db,now,productReceiptsEnabled:true,publicationEnabled:true,
  input:{id:productId,...input},verifyProductOrder:target=>verifyWorkRewardProductPrize(admin(model),target),
  authorize:async()=>({allowed:true,role:'owner',staffId:'42'})});
const productClose=time+60000;
assert.equal((await verify({action:'create',name:'Product draw',prize:'Gift',prize_kind:'product',
  prize_reference:variant,closes_at:productClose})).code,'created');
assert.equal((await verify({action:'publish'})).code,'published');
assert.equal((await call(m1,{action:'enter',id:productId})).code,'entered');
time=productClose;
assert.equal((await verify({action:'draw'})).code,'drawn');
const checkOrder={action:'verify_product_order',member:m1,order_id:order};
assert.equal((await verify(checkOrder)).code,'claim_required');
assert.equal((await call(m1,{action:'claim',id:productId},true,true)).code,'claimed');
assert.equal((await verify(checkOrder,{...shopify,displayFulfillmentStatus:'UNFULFILLED'})).code,'order_unverified');
assert.equal((await verify(checkOrder)).code,'product_fulfilled');
assert.equal((await verify(checkOrder,null)).code,'product_fulfilled');
assert.equal((await verify({...checkOrder,order_id:'gid://shopify/Order/790'})).code,'operation_conflict');
const myJill=(await call(m1,{action:'list'},true,true,true)).giveaways.find(row=>row.id===productId);
assert.equal(myJill.fulfilled_at,productClose);
assert.equal(myJill.order_id,undefined);
console.log('PASS My JILL Giveaways: publication gate, signed owner isolation, entry replay, cutoff, participation history gated automatic draws and canonical prize award receipts.');
