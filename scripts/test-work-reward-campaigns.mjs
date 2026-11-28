import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {executeWorkRewardAdjustment,recordWorkRewardAdjustment} from '../services/jill-order-desk/work-reward-adjustment-journal.mjs';
import {
  executeWorkRewardCampaignDistribution,previewWorkRewardCampaignTrigger,distributeWorkRewardCampaign,readWorkRewardCampaignExceptions,readWorkRewardCampaignDistributions,listWorkRewardCampaigns,normalizeWorkRewardCampaign,previewWorkRewardCampaign,saveWorkRewardCampaign,
} from '../services/jill-order-desk/work-reward-campaigns.mjs';

const sqlite=new DatabaseSync(':memory:');
for(const file of ['0017_work_reward_adjustment_journal.sql','0020_work_reward_campaign_drafts.sql',
  '0021_work_reward_campaign_distribution.sql']){
  sqlite.exec(readFileSync(new URL('../services/jill-order-desk/reward-proposals/'+file,import.meta.url),'utf8'));
}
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
  points_per_member:7,points_budget:50,member_limit:12,required_tag:'Early Access',state:'scheduled'};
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
const active={...command,campaign_id:crypto.randomUUID(),operation_id:crypto.randomUUID(),
  definition:{...definition,points_budget:8,member_limit:5}};
assert.equal((await save(active)).code,'saved');
const claim={campaign_id:active.campaign_id,member_id:'gid://shopify/Customer/123',operation_id:crypto.randomUUID(),
  expected_revision:1};
const distribute=(input,options={})=>distributeWorkRewardCampaign({...owner,input,
  loadMemberTags:async()=>['Early Access'],...options});
assert.equal((await distribute(claim,{loadMemberTags:async()=>['other']})).code,'member_ineligible');
loseAck=true;
assert.equal((await distribute(claim)).code,'unconfirmed');
assert.equal((await distribute({...claim,operation_id:crypto.randomUUID()})).code,'already_participating');
assert.equal((await distribute({...claim,operation_id:crypto.randomUUID(),
  member_id:'gid://shopify/Customer/124'})).code,'campaign_changed_or_limit_reached');
assert.deepEqual(sqlite.prepare('SELECT member_id,revision,delta FROM jill_work_reward_adjustments').all().map(row=>({...row})),
  [{member_id:claim.member_id,revision:1,delta:7}]);
const pause={...active,operation_id:crypto.randomUUID(),expected_revision:1,
  definition:{...active.definition,state:'paused'}};
assert.equal((await save(pause)).code,'saved');
assert.equal((await distribute(claim,{loadMemberTags:async()=>{throw Error('source offline');}})).code,'already_queued');
assert.equal((await distribute({...claim,expected_revision:2,operation_id:crypto.randomUUID()})).code,'campaign_unavailable');
const report=await readWorkRewardCampaignDistributions(owner);
assert.equal(report.code,'ready');
assert.equal(report.totals[0].queued,1);
assert.equal(report.totals[0].applied,0);
assert.equal(report.totals[0].points,7);
const operationId='jill:work:reward:'+claim.operation_id;
const execute=options=>executeWorkRewardCampaignDistribution({...owner,enabled:true,operationId,...options});
assert.equal((await execute({enabled:false})).code,'wallet_not_enabled');
assert.equal((await execute({authorize:staff.authorize})).code,'access_denied');
assert.equal((await execute({applyWallet:async()=>({code:'revision_conflict'})})).code,'revision_conflict');
assert.equal((await readWorkRewardCampaignDistributions(owner)).distributions[0].exception,'revision_conflict');
const exceptions=await readWorkRewardCampaignExceptions({...owner,search:'revision_conflict'});
assert.equal(exceptions.code,'ready');
assert.equal(exceptions.exceptions[0].operation_id,operationId);
assert.equal((await readWorkRewardCampaignExceptions({...owner,search:'Customer/123'})).exceptions.length,1);
assert.equal((await readWorkRewardCampaignExceptions({...owner,before:operationId})).exceptions.length,0);
assert.equal((await readWorkRewardCampaignExceptions({...staff,search:'revision_conflict'})).code,'access_denied');
const wallet=async()=>({code:'applied',balance_after:7,applied_at:'2026-11-28T00:00:00.000Z'});
assert.equal((await execute({applyWallet:wallet})).code,'applied');
assert.equal((await execute({applyWallet:async()=>{throw Error('duplicate wallet execution');}})).code,'already_applied');
const reversal={member_id:claim.member_id,operation_id:'jill:work:reward:'+crypto.randomUUID(),
  expected_revision:1,delta:-7,reverses:operationId,reason:'Reversed campaign award'};
assert.equal((await recordWorkRewardAdjustment({...owner,enabled:true,input:reversal,verifyMember:async()=>true})).code,'recorded');
assert.equal((await executeWorkRewardAdjustment({...owner,enabled:true,operationId:reversal.operation_id,
  applyWallet:async()=>({code:'applied',balance_after:0,applied_at:'2026-11-28T01:00:00.000Z'})})).code,'applied');
const finalReport=await readWorkRewardCampaignDistributions(owner);
assert.equal(finalReport.totals[0].exceptions,0);
assert.deepEqual((await readWorkRewardCampaignExceptions(owner)).exceptions,[]);
assert.equal(finalReport.totals[0].reversed,1);
assert.equal(finalReport.distributions[0].reversed_at,'2026-11-28T01:00:00.000Z');
const template=normalizeWorkRewardCampaign({...definition,trigger:'purchase_bonus',threshold:2000});
assert.equal(previewWorkRewardCampaignTrigger(template,{type:'purchase_bonus',eligibleSubtotalCents:1999}),false);
assert.equal(previewWorkRewardCampaignTrigger(template,{type:'purchase_bonus',eligibleSubtotalCents:2000}),true);
assert.equal(normalizeWorkRewardCampaign({...definition,trigger:'purchase_bonus',threshold:0}),null);
const eventCampaign={...active,campaign_id:crypto.randomUUID(),operation_id:crypto.randomUUID(),definition:template};
assert.equal((await save(eventCampaign)).code,'saved');
assert.equal((await distribute({...claim,campaign_id:eventCampaign.campaign_id,operation_id:crypto.randomUUID()})).code,
  'requires_event_source');
console.log('PASS campaign drafts: identity, immutable revisions, stale writes, lost response, duplication, scheduling, distribution limits, canonical journaling and pause recovery.');
