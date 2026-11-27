import {readWorkMerchantPermission} from './merchant-access.mjs';

const SHOP='jill-work.myshopify.com';
const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const UTC=/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/;
const safeCount=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const isDate=value=>typeof value==='string'&&UTC.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;

export function workRewardCampaignEnabled(env){
  return env.JILL_WORK_HOST_STAGE==='canary'&&env.JILL_WORK_HQ_REWARD_CAMPAIGN_DRAFTS_ENABLED==='true';
}

export function normalizeWorkRewardCampaign(input){
  if(!input||typeof input!=='object'||Array.isArray(input))return null;
  const {name,starts_at,ends_at,points_per_member,points_budget,member_limit,required_tag}=input;
  if(typeof name!=='string'||!name.trim()||name.trim().length>100||
    !isDate(starts_at)||!isDate(ends_at)||Date.parse(starts_at)>=Date.parse(ends_at)||
    !safeCount(points_per_member,1,1_000_000)||
    !safeCount(points_budget,points_per_member,1_000_000_000)||
    !safeCount(member_limit,1,1_000_000)||
    typeof required_tag!=='string'||required_tag.trim().length>100)return null;
  return {name:name.trim(),starts_at,ends_at,points_per_member,points_budget,member_limit,
    required_tag:required_tag.trim()};
}

/** Preview a saved rule. Execution requires a future atomic budget reservation and wallet receipt. */
export function previewWorkRewardCampaign(definition,memberTags,now){
  const budgetCapacity=Math.floor(definition.points_budget/definition.points_per_member);
  const tagMatch=definition.required_tag===''||memberTags.some(tag=>
    typeof tag==='string'&&tag.toLowerCase()===definition.required_tag.toLowerCase());
  const phase=now<Date.parse(definition.starts_at)?'upcoming':
    now>=Date.parse(definition.ends_at)?'expired':'in window';
  return {tagMatch,phase,capacity:Math.min(budgetCapacity,definition.member_limit)};
}

async function owner(db,session,action,authorize){
  const result=await authorize({db,session,action});
  return result?.allowed===true&&result.role==='owner'&&/^[1-9][0-9]{0,19}$/.test(result.staffId)?
    String(result.staffId):null;
}

export async function listWorkRewardCampaigns({db,session,authorize=readWorkMerchantPermission}){
  try{
    if(!await owner(db,session,'rewards.journal.read',authorize))return {code:'access_denied'};
    const response=await db.prepare(
      'SELECT current.campaign_id,current.revision,current.definition FROM jill_work_reward_campaign_revisions AS current '+
      'WHERE current.shop=? AND current.revision=(SELECT MAX(history.revision) FROM jill_work_reward_campaign_revisions AS history '+
      'WHERE history.shop=current.shop AND history.campaign_id=current.campaign_id) '+
      'ORDER BY current.created_at_ms DESC,current.campaign_id LIMIT 100'
    ).bind(SHOP).all();
    if(response.success!==true||!Array.isArray(response.results))return {code:'source_unavailable'};
    return {code:'ready',campaigns:response.results.map(row=>({...row,definition:JSON.parse(row.definition)}))};
  }catch{return {code:'source_unavailable'};}
}

export async function saveWorkRewardCampaign({db,session,input,authorize=readWorkMerchantPermission,now=Date.now}){
  const definition=normalizeWorkRewardCampaign(input?.definition);
  if(!definition||typeof input.campaign_id!=='string'||!ID.test(input.campaign_id)||
    typeof input.operation_id!=='string'||!ID.test(input.operation_id)||
    !safeCount(input.expected_revision,0,2147483646))return {code:'invalid_campaign'};
  const {campaign_id,operation_id,expected_revision}=input;
  const revision=expected_revision+1;
  const serialized=JSON.stringify(definition);
  try{
    const actor=await owner(db,session,'rewards.journal.write',authorize);
    if(!actor)return {code:'access_denied'};
    const receipt=()=>db.prepare('SELECT campaign_id,revision,actor_staff_id,definition FROM '+
      'jill_work_reward_campaign_revisions WHERE shop=? AND operation_id=?').bind(SHOP,operation_id).first();
    const replay=row=>row.campaign_id===campaign_id&&row.revision===revision&&row.actor_staff_id===actor&&
      row.definition===serialized?{code:'already_saved',revision}:{code:'operation_conflict'};
    const previous=await receipt();
    if(previous)return replay(previous);
    await db.prepare('INSERT INTO jill_work_reward_campaign_revisions '+
      '(shop,campaign_id,operation_id,revision,actor_staff_id,created_at_ms,definition) '+
      'SELECT ?,?,?,?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM jill_work_reward_campaign_revisions '+
      'WHERE shop=? AND campaign_id=?),0)=? ON CONFLICT DO NOTHING')
      .bind(SHOP,campaign_id,operation_id,revision,actor,now(),serialized,SHOP,campaign_id,expected_revision).run();
    const written=await receipt();
    if(!written)return {code:'stale_revision'};
    const result=replay(written);
    return result.code==='already_saved'?{code:'saved',revision}:result;
  }catch{return {code:'unconfirmed'};}
}
