import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {listWorkRewardGiveaways,readWorkRewardGiveawayEntries,runWorkRewardGiveaway}
  from '../services/jill-order-desk/work-reward-giveaways.mjs';

const sql=new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/0023_work_reward_giveaways.sql',import.meta.url),'utf8'));
let loseAck=false,time=1000;
const db={prepare(statement){
  const bind=(...args)=>({
    first:async()=>sql.prepare(statement).get(...args),
    all:async()=>({success:true,results:sql.prepare(statement).all(...args)}),
    run:async()=>{sql.prepare(statement).run(...args);if(loseAck){loseAck=false;throw Error('lost response');}},
  });
  return {...bind(),bind};
}};
const owner={db,authorize:async()=>({allowed:true,role:'owner',staffId:'42'}),now:()=>time,verifyMember:async()=>true};
const id=crypto.randomUUID();
const create={action:'create',name:'November draw',prize:'A gift',closes_at:2000};
const run=(input,extra={})=>runWorkRewardGiveaway({...owner,...extra,input:{id,...input}});
assert.equal((await run(create,{authorize:async()=>({allowed:true,role:'staff',staffId:'43'})})).code,'access_denied');
loseAck=true;
assert.equal((await run(create)).code,'unconfirmed');
assert.equal((await run(create)).code,'created');
assert.equal((await run({...create,prize:'Other'})).code,'operation_conflict');
assert.equal((await run({action:'draw'})).code,'still_open');
const member='gid://shopify/Customer/123';
assert.equal((await run({action:'enter',member},{verifyMember:async()=>false})).code,'member_unverified');
assert.equal((await run({action:'enter',member})).code,'entered');
assert.equal((await run({action:'enter',member})).code,'entered');
time=2000;
assert.equal((await run(create)).code,'created');
assert.equal((await run({action:'enter',member},{verifyMember:async()=>{throw Error('source unavailable');}})).code,'entered');
assert.equal((await run({action:'enter',member:'gid://shopify/Customer/124'})).code,'entry_closed');
assert.equal((await run({action:'fulfill',member})).code,'winner_required');
loseAck=true;
assert.equal((await run({action:'draw'})).code,'unconfirmed');
assert.deepEqual(await run({action:'draw'}),{code:'drawn',winners:[member]});
assert.equal((await run({action:'fulfill',member})).code,'fulfilled');
time=2500;
assert.equal((await run({action:'fulfill',member})).code,'fulfilled');
const listed=await listWorkRewardGiveaways(owner);
assert.equal(listed.giveaways[0].entries,1);
assert.equal(listed.giveaways[0].winners[0].fulfilled_at,2000);
assert.equal(listed.giveaways[0].winners[0].member_id,member);
const id2=crypto.randomUUID();
const second=(input,extra={})=>runWorkRewardGiveaway({...owner,...extra,input:{id:id2,...input}});
assert.equal((await second({...create,opens_at:3000,closes_at:4000,winner_count:2,required_tag:'VIP',
  prize_kind:'points',prize_reference:'25'})).code,'created');
assert.equal((await second({action:'enter',member})).code,'entry_not_open');
time=3000;
assert.equal((await second({action:'enter',member},{verifyMember:async()=>['regular']})).code,'ineligible');
for(const id of ['123','124','125']){
  assert.equal((await second({action:'enter',member:'gid://shopify/Customer/'+id},
    {verifyMember:async()=>['vip']})).code,'entered');
}
time=4000;
const firstDraw=await second({action:'draw'});
assert.equal(firstDraw.winners.length,2);
assert.equal(new Set(firstDraw.winners).size,2);
assert.deepEqual(await second({action:'draw'}),firstDraw);
assert.equal((await second({action:'fulfill',member:firstDraw.winners[0]})).code,'prize_execution_disabled');
assert.throws(()=>sql.exec('DELETE FROM jill_work_reward_giveaway_draw'),/immutable/);
const history=await readWorkRewardGiveawayEntries({...owner,giveawayId:id});
assert.equal(history.code,'ready');
assert.equal(history.entries[0].member_id,member);
assert.equal(history.entries[0].fulfilled_at,2000);
assert.deepEqual((await readWorkRewardGiveawayEntries({...owner,giveawayId:id,before:member})).entries,[]);
assert.equal((await readWorkRewardGiveawayEntries({...owner,giveawayId:id,
  authorize:async()=>({allowed:true,role:'staff',staffId:'43'})})).code,'access_denied');
console.log('PASS Giveaways: verified entries, cutoff, one stable winner, idempotent fulfillment and lost-response recovery.');
