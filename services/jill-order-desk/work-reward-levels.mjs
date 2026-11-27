import {readWorkMerchantPermission} from './merchant-access.mjs';
import {workRewardJournalEnabled} from './work-reward-adjustment-journal.mjs';

const SHOP='jill-work.myshopify.com';
const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const integer=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const clean=value=>typeof value==='string'?value.trim():'';

export function workRewardLevelsEnabled(env){
  return workRewardJournalEnabled(env)&&env.JILL_WORK_HQ_REWARD_LEVELS_ENABLED==='true';
}

export function normalizeWorkRewardLevels(input){
  if(!Array.isArray(input)||!input.length||input.length>12)return null;
  const names=new Set();
  let previous=-1;
  const levels=[];
  for(const entry of input){
    const name=clean(entry?.name);
    const benefit=clean(entry?.benefit);
    const minimum=entry?.minimum;
    if(!name||name.length>60||names.has(name.toLowerCase())||typeof entry?.benefit!=='string'||benefit.length>240||
      !integer(minimum,1_000_000_000)||minimum<=previous||(!levels.length&&minimum!==0))return null;
    names.add(name.toLowerCase());
    previous=minimum;
    levels.push({name,benefit,minimum});
  }
  return levels;
}

/** Qualification uses Shopify's purchase-earned lifetime points, never spendable balance. */
export function workRewardLevelProgress(levels,lifetimeEarned){
  const policy=normalizeWorkRewardLevels(levels);
  if(!policy||!integer(lifetimeEarned,Number.MAX_SAFE_INTEGER))return null;
  const nextIndex=policy.findIndex(level=>level.minimum>lifetimeEarned);
  const current=nextIndex<0?policy.at(-1):policy[nextIndex-1];
  const next=nextIndex<0?null:policy[nextIndex];
  return {current,next,remaining:next?next.minimum-lifetimeEarned:0};
}

async function authorizeOwner(db,session,action,authorize){
  const grant=await authorize({db,session,action});
  return grant?.allowed===true&&grant.role==='owner'&&/^[1-9][0-9]{0,19}$/.test(grant.staffId)?
    String(grant.staffId):null;
}

export async function readWorkRewardLevels({db,session,authorize=readWorkMerchantPermission}){
  try{
    if(!await authorizeOwner(db,session,'rewards.journal.read',authorize))return {code:'access_denied'};
    const row=await db.prepare('SELECT revision,levels FROM jill_work_reward_level_revisions WHERE shop=? '+
      'ORDER BY revision DESC LIMIT 1').bind(SHOP).first();
    if(!row)return {code:'ready',levels:[],revision:0};
    const levels=normalizeWorkRewardLevels(JSON.parse(row.levels));
    return levels?{code:'ready',levels,revision:row.revision}:{code:'source_unavailable'};
  }catch{return {code:'source_unavailable'};}
}

export async function saveWorkRewardLevels({db,session,input,authorize=readWorkMerchantPermission}){
  const levels=normalizeWorkRewardLevels(input?.levels);
  if(!levels||typeof input.operation_id!=='string'||!ID.test(input.operation_id)||
    !integer(input.expected_revision,2147483646))return {code:'invalid_levels'};
  const {operation_id,expected_revision}=input;
  const revision=expected_revision+1;
  const policy=JSON.stringify(levels);
  try{
    const actor=await authorizeOwner(db,session,'rewards.journal.write',authorize);
    if(!actor)return {code:'access_denied'};
    const receipt=()=>db.prepare('SELECT revision,actor_staff_id,levels FROM jill_work_reward_level_revisions '+
      'WHERE shop=? AND operation_id=?').bind(SHOP,operation_id).first();
    const matches=row=>row.revision===revision&&row.actor_staff_id===actor&&row.levels===policy;
    const existing=await receipt();
    if(existing)return {code:matches(existing)?'already_saved':'operation_conflict'};
    await db.prepare('INSERT INTO jill_work_reward_level_revisions (shop,revision,operation_id,actor_staff_id,levels) '+
      'SELECT ?,?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM jill_work_reward_level_revisions WHERE shop=?),0)=? '+
      'ON CONFLICT DO NOTHING').bind(SHOP,revision,operation_id,actor,policy,SHOP,expected_revision).run();
    const saved=await receipt();
    return {code:saved?(matches(saved)?'saved':'operation_conflict'):'stale_revision'};
  }catch{return {code:'unconfirmed'};}
}
