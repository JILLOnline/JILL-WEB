import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {
  listWorkRewardCampaigns,normalizeWorkRewardCampaign,previewWorkRewardCampaign,saveWorkRewardCampaign,
} from '../services/jill-order-desk/work-reward-campaigns.mjs';

const sqlite=new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/0020_work_reward_campaign_drafts.sql',import.meta.url),'utf8'));
let loseAck=false;
const db={prepare(sql){
  return {bind(...args){
    return {
      first:async()=>sqlite.prepare(sql).get(...args),
      all:async()=>({success:true,results:sqlite.prepare(sql).all(...args)}),
      run:async()=>{sqlite.prepare(sql).run(...args);if(loseAck){loseAck=false;throw Error('lost response');}},
    };
  }};
}};
const owner={db,authorize:async()=>({allowed:true,role:'owner',staffId:'42'}),now:()=>1795798800000};
const staff={...owner,authorize:async()=>({allowed:true,role:'staff',staffId:'21'})};
const definition={name:'November bonus',starts_at:'2026-11-27T00:00:00.000Z',ends_at:'2026-11-29T00:00:00.000Z',
  points_per_member:7,points_budget:50,member_limit:12,required_tag:'Early Access'};
assert.deepEqual(normalizeWorkRewardCampaign(definition),definition);
assert.equal(normalizeWorkRewardCampaign({...definition,starts_at:'2026-11-31T00:00:00.000Z'}),null);
assert.equal(normalizeWorkRewardCampaign({...definition,points_budget:6}),null);
assert.deepEqual(previewWorkRewardCampaign(definition,['early access'],Date.parse(definition.starts_at)),
  {tagMatch:true,phase:'in window',capacity:7});
assert.deepEqual(previewWorkRewardCampaign({...definition,member_limit:3},['other'],Date.parse(definition.ends_at)),
  {tagMatch:false,phase:'expired',capacity:3});
const command={campaign_id:crypto.randomUUID(),operation_id:crypto.randomUUID(),expected_revision:0,definition};
const save=(input,context=owner)=>saveWorkRewardCampaign({...context,input});
assert.equal((await save(command,staff)).code,'access_denied');
assert.equal((await listWorkRewardCampaigns(staff)).code,'access_denied');
loseAck=true;
assert.equal((await save(command)).code,'unconfirmed');
const second={...command,operation_id:crypto.randomUUID(),expected_revision:1,
  definition:{...definition,name:'Updated campaign'}};
assert.equal((await save(second)).code,'saved');
assert.equal((await save(command)).code,'already_saved');
assert.equal((await save({...command,definition:{...definition,name:'Different'}})).code,'operation_conflict');
assert.equal((await save({...second,operation_id:crypto.randomUUID()})).code,'stale_revision');
const copy={...command,campaign_id:crypto.randomUUID(),operation_id:crypto.randomUUID(),
  definition:{...definition,name:'Campaign copy'}};
assert.equal((await save(copy)).code,'saved');
const listed=await listWorkRewardCampaigns(owner);
assert.equal(listed.code,'ready');
assert.deepEqual(new Map(listed.campaigns.map(row=>[row.revision,row.definition.name])),
  new Map([[2,'Updated campaign'],[1,'Campaign copy']]));
assert.throws(()=>sqlite.exec('DELETE FROM jill_work_reward_campaign_revisions'),/immutable/);
console.log('PASS campaign drafts: identity, immutable revisions, stale writes, lost response, duplication, scheduling and budget preview.');
