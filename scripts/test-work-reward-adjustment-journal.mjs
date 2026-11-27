import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {
  executeWorkRewardAdjustment,readWorkRewardAdjustmentHistory,recordWorkRewardAdjustment,
} from '../services/jill-order-desk/work-reward-adjustment-journal.mjs';

const sqlite=new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/0017_work_reward_adjustment_journal.sql',import.meta.url),'utf8'));
let loseAck=false;
const db={prepare(sql){
  return {bind(...args){
    return {
      first:async()=>sqlite.prepare(sql).get(...args)??null,
      all:async()=>({success:true,results:sqlite.prepare(sql).all(...args)}),
      run:async()=>{
        sqlite.prepare(sql).run(...args);
        if(loseAck){loseAck=false;throw Error('lost acknowledgment');}
      },
    };
  }};
}};
const member='gid://shopify/Customer/123';
const authority=async()=>({allowed:true,role:'owner',staffId:'42'});
const actor={db,enabled:true,authorize:authority,verifyMember:async id=>id===member,now:()=>1800000000000};
const command=(n,revision,delta)=>({
  member_id:member,operation_id:`jill:work:reward:11111111-2222-4333-8444-${String(n).padStart(12,'0')}`,
  expected_revision:revision,delta,reason:'Approved service adjustment',
});
const write=(input,options={})=>recordWorkRewardAdjustment({...actor,...options,input});
assert.equal((await write(command(1,0,20),{enabled:false})).code,'not_enabled');
assert.equal((await write(command(1,0,20),{authorize:async()=>({allowed:true,role:'staff',staffId:'55'})})).code,'access_denied');
assert.equal((await write(command(1,0,0))).code,'invalid_adjustment');
assert.equal((await write(command(1,0,20),{verifyMember:async()=>false})).code,'member_unverified');
const [first,competing]=await Promise.all([write(command(1,0,20)),write(command(2,0,30))]);
assert.equal(first.code,'recorded');
assert.equal(competing.code,'stale_revision');
assert.equal(first.receipt.delta,20);
loseAck=true;
assert.equal((await write(command(3,1,-7))).code,'unconfirmed');
const replay=await write(command(3,1,-7),{verifyMember:async()=>{throw Error('source unavailable');}});
assert.equal(replay.code,'already_recorded');
assert.equal(replay.receipt.delta,-7);
assert.equal((await write(command(3,1,-8))).code,'operation_conflict');
assert.equal((await write(command(3,1,-7),{authorize:async()=>({allowed:true,role:'owner',staffId:'99'})})).code,'operation_conflict');
assert.throws(()=>sqlite.exec('UPDATE jill_work_reward_adjustments SET delta=9'),/immutable/);
assert.throws(()=>sqlite.exec('DELETE FROM jill_work_reward_adjustments'),/immutable/);

for(let i=3;i<=52;i++)assert.equal((await write(command(i+1,i-1,1))).code,'recorded');
const firstPage=await readWorkRewardAdjustmentHistory({...actor,memberId:member});
assert.equal(firstPage.entries.length,50);
assert.equal(firstPage.entries[0].revision,52);
assert.equal(firstPage.next_before,3);
const lastPage=await readWorkRewardAdjustmentHistory({...actor,memberId:member,before:firstPage.next_before});
assert.deepEqual(lastPage.entries.map(row=>row.delta),[-7,20]);
assert.equal(lastPage.next_before,null);
assert.equal((await readWorkRewardAdjustmentHistory({...actor,memberId:'gid://shopify/Customer/456'})).entries.length,0);
let walletCalls=0;
const execution={...actor,operationId:command(1,0,20).operation_id};
const applyWallet=async receipt=>{
  assert.equal(receipt.delta,20);
  walletCalls++;
  return {code:walletCalls===1?'applied':'already_applied',balance_after:25,applied_at:'2026-11-27T15:00:00.000Z'};
};
assert.equal((await executeWorkRewardAdjustment({...execution,enabled:false,applyWallet})).code,'wallet_not_enabled');
assert.equal((await executeWorkRewardAdjustment({...execution,authorize:async()=>({allowed:true,role:'owner',staffId:'99'}),applyWallet})).code,'access_denied');
loseAck=true;
assert.equal((await executeWorkRewardAdjustment({...execution,applyWallet})).code,'unconfirmed');
assert.equal((await executeWorkRewardAdjustment({...execution,applyWallet})).code,'already_applied');
assert.equal(walletCalls,1);
assert.throws(()=>sqlite.exec('UPDATE jill_work_reward_adjustment_applications SET balance_after=9'),/immutable/);
const appliedHistory=await readWorkRewardAdjustmentHistory({...actor,memberId:member,before:3});
assert.equal(appliedHistory.entries.at(-1).balance_after,25);
const reversal={...command(54,52,-20),reverses:command(1,0,20).operation_id};
assert.equal((await write({...reversal,delta:20})).code,'invalid_reversal');
assert.equal((await write({...reversal,reverses:command(3,1,-7).operation_id,delta:7})).code,'invalid_reversal');
assert.equal((await write(reversal)).code,'recorded');
assert.equal((await write(reversal)).code,'already_recorded');
assert.equal((await write({...command(55,53,-20),reverses:reversal.reverses})).code,'invalid_reversal');
const original=await readWorkRewardAdjustmentHistory({...actor,memberId:member,before:2});
assert.equal(original.entries[0].has_reversal,1);
assert.equal(original.latest_revision,53);
console.log('PASS WORK Rewards adjustment journal: owner gate, member proof, CAS, replay after lost acknowledgment, immutability and cursor history.');
