import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {
  readWorkRewardAdjustmentHistory,recordWorkRewardAdjustment,
} from '../services/jill-order-desk/work-reward-adjustment-journal.mjs';

const sqlite=new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/0015_work_reward_adjustment_journal.sql',import.meta.url),'utf8'));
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
console.log('PASS WORK Rewards adjustment journal: owner gate, member proof, CAS, replay after lost acknowledgment, immutability and cursor history.');
