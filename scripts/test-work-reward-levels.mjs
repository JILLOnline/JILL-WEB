import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {normalizeWorkRewardLevels,readWorkRewardLevels,saveWorkRewardLevels,workRewardLevelProgress}
  from '../services/jill-order-desk/work-reward-levels.mjs';

const sqlite=new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/0022_work_reward_levels.sql',import.meta.url),'utf8'));
let loseResponse=false;
const db={prepare(sql){
  return {bind(...args){
    return {first:async()=>sqlite.prepare(sql).get(...args),run:async()=>{
      sqlite.prepare(sql).run(...args);
      if(loseResponse){loseResponse=false;throw Error('lost response');}
    }};
  }};
}};
const owner={db,authorize:async()=>({allowed:true,role:'owner',staffId:'42'})};
const staff={...owner,authorize:async()=>({allowed:true,role:'staff',staffId:'43'})};
const levels=[
  {name:'Member',minimum:0,benefit:'Standard Rewards'},
  {name:'Gold',minimum:60,benefit:'Priority booking'},
  {name:'Platinum',minimum:200,benefit:'Early access'},
];
assert.deepEqual(normalizeWorkRewardLevels(levels),levels);
assert.equal(normalizeWorkRewardLevels(levels.slice(1)),null);
assert.equal(normalizeWorkRewardLevels([levels[0],{...levels[1],name:'member'}]),null);
assert.equal(normalizeWorkRewardLevels([levels[0],{...levels[1],minimum:0}]),null);
assert.equal(workRewardLevelProgress(levels,null),null);
assert.equal(workRewardLevelProgress(levels,59).remaining,1);
assert.equal(workRewardLevelProgress(levels,60).current.name,'Gold');
assert.equal(workRewardLevelProgress(levels,200).next,null);
assert.equal((await readWorkRewardLevels(staff)).code,'access_denied');
assert.deepEqual(await readWorkRewardLevels(owner),{code:'ready',levels:[],revision:0});
const command={operation_id:crypto.randomUUID(),expected_revision:0,levels};
const save=(input,context=owner)=>saveWorkRewardLevels({...context,input});
assert.equal((await save(command,staff)).code,'access_denied');
loseResponse=true;
assert.equal((await save(command)).code,'unconfirmed');
const updated=[...levels,{name:'Founders',minimum:500,benefit:'Invitations'}];
assert.equal((await save({operation_id:crypto.randomUUID(),expected_revision:1,levels:updated})).code,'saved');
assert.equal((await save(command)).code,'already_saved');
assert.equal((await save({...command,levels:updated})).code,'operation_conflict');
assert.equal((await save({...command,operation_id:crypto.randomUUID()})).code,'stale_revision');
assert.deepEqual(await readWorkRewardLevels(owner),{code:'ready',levels:updated,revision:2});
assert.throws(()=>sqlite.exec('DELETE FROM jill_work_reward_level_revisions'),/immutable/);
console.log('PASS Levels: qualification boundaries, validation, Owner access, immutable revisions and lost-response recovery.');
