import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {readWorkRewardAutomation,retryWorkRewardAutomation,runScheduledWorkRewardAutomation}
  from '../services/jill-order-desk/work-reward-automation.mjs';
const sql=new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/0026_work_reward_automation_history.sql',import.meta.url),'utf8'));
let lost=false;
const db={prepare(statement){
  const bind=(...args)=>({first:async()=>sql.prepare(statement).get(...args),
    all:async()=>({success:true,results:sql.prepare(statement).all(...args)}),
    run:async()=>{sql.prepare(statement).run(...args);if(lost&&statement.includes('automation_results VALUES')){
      lost=false;throw Error('response lost');
    }}});
  return {...bind(),bind};
}};
let at=1795824000000,calls=0;
const now=()=>at;
const owner={db,now,authorize:async()=>({allowed:true,role:'owner',staffId:42})};
const staff={...owner,authorize:async()=>({allowed:true,role:'staff',staffId:43})};
const process=async()=>{calls++;return {code:'processed',examined:2};};
await runScheduledWorkRewardAutomation({db,now,process:async()=>({code:'source_unavailable'})});
const failed=(await readWorkRewardAutomation(owner)).runs[0];
assert.equal(failed.retryable,true);
assert.equal((await readWorkRewardAutomation(staff)).code,'access_denied');
const input={id:crypto.randomUUID(),retry_of:failed.id};
const attempt=(data=input,context=owner)=>retryWorkRewardAutomation({...context,process,input:data,enabled:true});
assert.equal((await attempt(input,staff)).code,'access_denied');
at+=1000;
lost=true;
assert.equal((await attempt()).code,'unconfirmed');
assert.equal((await attempt()).code,'processed');
assert.equal((await attempt({...input,id:crypto.randomUUID()})).code,'retry_unavailable');
assert.equal(calls,1);
const runs=(await readWorkRewardAutomation(owner)).runs;
assert.equal(runs.length,2);
assert.equal(runs[0].examined,2);
assert.equal(runs[1].retryable,false);
at+=1000;
assert.equal((await runScheduledWorkRewardAutomation({db,now,process:async()=>{throw Error('interrupted');}})).code,'unconfirmed');
const interrupted=(await readWorkRewardAutomation(owner)).runs[0];
assert.equal(interrupted.retryable,false);
at+=300000;
assert.equal((await readWorkRewardAutomation(owner)).runs[0].retryable,true);
assert.equal((await attempt({id:crypto.randomUUID(),retry_of:interrupted.id})).code,'processed');
const failedOnly=await readWorkRewardAutomation({...owner,search:'giveaway drawing',status:'source_unavailable'});
assert.deepEqual(failedOnly.runs.map(row=>row.id),[failed.id]);
assert.equal(failedOnly.runs[0].retryable,false);
assert.equal((await readWorkRewardAutomation({...owner,search:input.id})).runs[0].id,input.id);
assert.equal((await readWorkRewardAutomation({...owner,status:'interrupted'})).runs[0].id,interrupted.id);
assert.ok((await readWorkRewardAutomation({...owner,beforeId:interrupted.id})).runs.every(row=>row.started_at<interrupted.started_at));
assert.equal((await readWorkRewardAutomation({...owner,search:'%'})).runs.length,0);
console.log('PASS automation history: scheduled outcomes, Owner-only retries, lost acknowledgments and interrupted runs.');
