import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleWorkCustomerGiveaways} from '../backend/work-customer-giveaways.mjs';
import {readWorkRewardGiveawayEntries,runDueWorkRewardGiveawayDraws,runWorkRewardGiveaway} from '../services/jill-order-desk/work-reward-giveaways.mjs';

const sqlite=new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON');
for(const file of ['0023_work_reward_giveaways.sql','0024_work_reward_giveaway_publication.sql',
  '0025_work_reward_giveaway_automatic_draw.sql','0027_work_reward_giveaway_claim.sql']){
  sqlite.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/'+file,import.meta.url),'utf8'));
}
const db={prepare(query){
  const bind=(...args)=>({first:async()=>sqlite.prepare(query).get(...args),run:async()=>sqlite.prepare(query).run(...args),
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
const call=async(member,command,enabled=true,claimsEnabled=false)=>{
  const request=new Request('https://work.example/jill-reward-giveaways',{method:'POST',
    headers:{Authorization:'Bearer '+token(member),'Content-Type':'application/json'},body:JSON.stringify(command)});
  return (await handleWorkCustomerGiveaways({request,enabled,claimsEnabled,db,now,shopifyAppSecret:secret})).json();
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
console.log('PASS My JILL Giveaways: publication gate, signed owner isolation, entry replay, cutoff, participation history and gated automatic draws.');
