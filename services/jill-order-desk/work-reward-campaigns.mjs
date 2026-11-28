import {readWorkMerchantPermission} from './merchant-access.mjs';
import {executeWorkRewardAdjustment,workRewardJournalEnabled} from './work-reward-adjustment-journal.mjs';

const SHOP='jill-work.myshopify.com';
const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MEMBER=/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/;
const UTC=/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/;
const safeCount=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const isDate=value=>typeof value==='string'&&UTC.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;

export function workRewardCampaignEnabled(env){
  return env.JILL_WORK_HOST_STAGE==='canary'&&env.JILL_WORK_HQ_REWARD_CAMPAIGN_DRAFTS_ENABLED==='true';
}

export function workRewardCampaignDistributionEnabled(env){
  return workRewardCampaignEnabled(env)&&workRewardJournalEnabled(env)&&
    env.JILL_WORK_HQ_REWARD_CAMPAIGN_DISTRIBUTION_ENABLED==='true';
}

export const WORK_REWARD_CAMPAIGN_TEMPLATES=Object.freeze({
  manual:{label:'Manual points award',conditionLabel:'',minimum:0,maximum:0},
  purchase_bonus:{label:'Purchase bonus',conditionLabel:'Minimum eligible purchase (cents)',minimum:1,maximum:100_000_000},
  welcome:{label:'Welcome reward',conditionLabel:'',minimum:0,maximum:0},
  celebration:{label:'Celebration reward',conditionLabel:'',minimum:0,maximum:0},
  win_back:{label:'Win-back reward',conditionLabel:'Days since last qualifying purchase',minimum:1,maximum:3650},
});

export function previewWorkRewardCampaignTrigger(definition,facts){
  const type=definition.trigger??'manual';
  if(type==='manual')return true;
  if(!facts||facts.type!==type)return false;
  if(type==='purchase_bonus')return safeCount(facts.eligibleSubtotalCents,definition.threshold,100_000_000);
  if(type==='win_back')return safeCount(facts.inactiveDays,definition.threshold,3650);
  return facts.qualifies===true;
}

export function normalizeWorkRewardCampaign(input){
  if(!input||typeof input!=='object'||Array.isArray(input))return null;
  const {name,starts_at,ends_at,points_per_member,points_budget,member_limit,required_tag,state='draft',trigger='manual',threshold}=input;
  const template=Object.hasOwn(WORK_REWARD_CAMPAIGN_TEMPLATES,trigger)?WORK_REWARD_CAMPAIGN_TEMPLATES[trigger]:null;
  if(!template||(template.conditionLabel&&!safeCount(threshold,template.minimum,template.maximum))||
    typeof name!=='string'||!name.trim()||name.trim().length>100||/[\u0000-\u001f\u007f]/.test(name.trim())||
    !['draft','scheduled','paused'].includes(state)||
    !isDate(starts_at)||!isDate(ends_at)||Date.parse(starts_at)>=Date.parse(ends_at)||
    !safeCount(points_per_member,1,1_000_000)||
    !safeCount(points_budget,points_per_member,1_000_000_000)||
    !safeCount(member_limit,1,1_000_000)||
    typeof required_tag!=='string'||required_tag.trim().length>100)return null;
  return {name:name.trim(),starts_at,ends_at,points_per_member,points_budget,member_limit,
    required_tag:required_tag.trim(),state,...(trigger==='manual'?{}:{trigger}),
    ...(template.conditionLabel?{threshold}:{})};
}

/** Preview the validated schedule and the initial budget ceiling. */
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

export async function distributeWorkRewardCampaign({
  db,session,input,loadMemberTags,authorize=readWorkMerchantPermission,now=Date.now,
}){
  const {campaign_id,member_id,operation_id,expected_revision}=input??{};
  if(typeof campaign_id!=='string'||!ID.test(campaign_id)||typeof member_id!=='string'||!MEMBER.test(member_id)||
    typeof operation_id!=='string'||!ID.test(operation_id)||!safeCount(expected_revision,1,2147483647))
    return {code:'invalid_distribution'};

  const journalId='jill:work:reward:'+operation_id;
  try{
    const actor=await owner(db,session,'rewards.journal.write',authorize);
    if(!actor)return {code:'access_denied'};
    const receipt=()=>db.prepare('SELECT campaign_id,campaign_revision,member_id,actor_staff_id,points FROM '+
      'jill_work_reward_campaign_distributions WHERE shop=? AND operation_id=?').bind(SHOP,journalId).first();
    const recover=row=>row.campaign_id===campaign_id&&row.campaign_revision===expected_revision&&
      row.member_id===member_id&&row.actor_staff_id===actor?
      {code:'already_queued',operation_id:journalId,points:row.points}:{code:'operation_conflict'};
    const previous=await receipt();
    if(previous)return recover(previous);

    const campaign=await db.prepare('SELECT revision,definition FROM jill_work_reward_campaign_revisions '+
      'WHERE shop=? AND campaign_id=? ORDER BY revision DESC LIMIT 1').bind(SHOP,campaign_id).first();
    if(campaign?.revision!==expected_revision)return {code:'stale_revision'};
    const definition=normalizeWorkRewardCampaign(JSON.parse(campaign.definition));
    if(!definition||definition.state!=='scheduled')return {code:'campaign_unavailable'};
    if((definition.trigger??'manual')!=='manual')return {code:'requires_event_source'};
    const tags=await loadMemberTags(member_id);
    if(!Array.isArray(tags))return {code:'member_unverified'};
    if(await owner(db,session,'rewards.journal.write',authorize)!==actor)return {code:'access_denied'};

    const time=now();
    const preview=previewWorkRewardCampaign(definition,tags,time);
    if(!preview.tagMatch)return {code:'member_ineligible'};
    if(preview.phase!=='in window')return {code:'outside_window'};
    await db.prepare('INSERT INTO jill_work_reward_campaign_distributions '+
      '(shop,campaign_id,campaign_revision,member_id,operation_id,actor_staff_id,points,created_at_ms) '+
      'SELECT ?,?,?,?,?,?,?,? WHERE (SELECT MAX(revision) FROM jill_work_reward_campaign_revisions WHERE shop=? AND campaign_id=?)=? '+
      'AND (SELECT COUNT(*) FROM jill_work_reward_campaign_distributions WHERE shop=? AND campaign_id=?)<? '+
      'AND (SELECT COALESCE(SUM(points),0) FROM jill_work_reward_campaign_distributions WHERE shop=? AND campaign_id=?)<=? '+
      'ON CONFLICT DO NOTHING').bind(SHOP,campaign_id,expected_revision,member_id,journalId,actor,definition.points_per_member,
        time,SHOP,campaign_id,expected_revision,SHOP,campaign_id,definition.member_limit,SHOP,campaign_id,
        definition.points_budget-definition.points_per_member).run();
    const saved=await receipt();
    if(saved){
      const result=recover(saved);
      return result.code==='already_queued'?{...result,code:'queued'}:result;
    }
    const existing=await db.prepare('SELECT operation_id FROM jill_work_reward_campaign_distributions '+
      'WHERE shop=? AND campaign_id=? AND member_id=?').bind(SHOP,campaign_id,member_id).first();
    if(existing)return {code:'already_participating'};
    return {code:'campaign_changed_or_limit_reached'};
  }catch{return {code:'unconfirmed'};}
}

const EXECUTION_EXCEPTION_CODES=new Set([
  'unconfirmed','revision_conflict','history_capacity','member_unverified',
  'operation_conflict','invalid_reversal','insufficient_points',
]);

/** Apply the existing journal operation and leave definitive wallet truth in its existing receipt. */
export async function executeWorkRewardCampaignDistribution({
  db,session,enabled=false,operationId,applyWallet,authorize=readWorkMerchantPermission,now=Date.now,
}){
  if(!enabled)return {code:'wallet_not_enabled'};
  if(typeof operationId!=='string'||!operationId.startsWith('jill:work:reward:')||
    !ID.test(operationId.slice('jill:work:reward:'.length)))return {code:'invalid_distribution'};
  try{
    const actor=await owner(db,session,'rewards.journal.write',authorize);
    if(!actor)return {code:'access_denied'};
    const distribution=await db.prepare('SELECT actor_staff_id FROM jill_work_reward_campaign_distributions '+
      'WHERE shop=? AND operation_id=?').bind(SHOP,operationId).first();
    if(distribution?.actor_staff_id!==actor)return {code:'access_denied'};
    const attemptedAt=now();
    const result=await executeWorkRewardAdjustment({db,session,enabled,operationId,applyWallet,authorize});
    if(EXECUTION_EXCEPTION_CODES.has(result.code)){
      await db.prepare('INSERT INTO jill_work_reward_campaign_execution_status '+
        '(shop,operation_id,outcome,attempted_at_ms) VALUES (?,?,?,?) '+
        'ON CONFLICT (shop,operation_id) DO UPDATE SET outcome=excluded.outcome,attempted_at_ms=excluded.attempted_at_ms '+
        'WHERE attempted_at_ms<=excluded.attempted_at_ms')
        .bind(SHOP,operationId,result.code,attemptedAt).run();
    }
    return result;
  }catch{return {code:'unconfirmed'};}
}

export async function readWorkRewardCampaignDistributions({db,session,authorize=readWorkMerchantPermission}){
  try{
    if(!await owner(db,session,'rewards.journal.read',authorize))return {code:'access_denied'};
    const joins=' FROM jill_work_reward_campaign_distributions d '+
      'LEFT JOIN jill_work_reward_adjustment_applications a ON a.shop=d.shop AND a.operation_id=d.operation_id '+
      'LEFT JOIN jill_work_reward_adjustments r ON r.shop=d.shop AND r.reverses=d.operation_id '+
      'LEFT JOIN jill_work_reward_adjustment_applications reversed ON reversed.shop=r.shop AND reversed.operation_id=r.operation_id '+
      'LEFT JOIN jill_work_reward_campaign_execution_status x ON x.shop=d.shop AND x.operation_id=d.operation_id ';
    const totals=await db.prepare('SELECT d.campaign_id,COUNT(*) AS queued,SUM(d.points) AS points,'+
      'COUNT(a.operation_id) AS applied,COUNT(reversed.operation_id) AS reversed,'+
      'SUM(CASE WHEN a.operation_id IS NULL AND x.outcome IS NOT NULL THEN 1 ELSE 0 END) AS exceptions'+
      joins+'WHERE d.shop=? GROUP BY d.campaign_id').bind(SHOP).all();
    const recent=await db.prepare('SELECT d.campaign_id,d.member_id,d.points,d.operation_id,d.created_at_ms,a.applied_at,'+
      'reversed.applied_at AS reversed_at,CASE WHEN a.operation_id IS NULL THEN x.outcome END AS exception'+
      joins+'WHERE d.shop=? ORDER BY d.created_at_ms DESC,d.operation_id DESC LIMIT 50').bind(SHOP).all();
    if(!totals.success||!recent.success)return {code:'source_unavailable'};
    return {code:'ready',totals:totals.results,distributions:recent.results};
  }catch{return {code:'source_unavailable'};}
}

/** Query outstanding exceptions before paging so recent successes cannot hide older failures.
 * @param {{db:any,session?:any,authorize?:typeof readWorkMerchantPermission,before?:string|null,search?:string}} options
 */
export async function readWorkRewardCampaignExceptions({db,session,authorize=readWorkMerchantPermission,before=null,search=''}){
  const prefix='jill:work:reward:';
  if(typeof search!=='string'||search.length>100||
    (before!==null&&(typeof before!=='string'||!before.startsWith(prefix)||!ID.test(before.slice(prefix.length)))))
    return {code:'invalid_filter'};
  try{
    if(!await owner(db,session,'rewards.journal.read',authorize))return {code:'access_denied'};
    const result=await db.prepare('SELECT d.campaign_id,d.member_id,d.points,d.operation_id,x.outcome AS exception,x.attempted_at_ms '+
      'FROM jill_work_reward_campaign_execution_status x JOIN jill_work_reward_campaign_distributions d USING (shop,operation_id) '+
      'LEFT JOIN jill_work_reward_adjustment_applications a USING (shop,operation_id) '+
      'WHERE x.shop=? AND a.operation_id IS NULL AND instr(lower(d.operation_id||\' \'||d.member_id||\' \'||x.outcome),?)>0 '+
      'AND (? IS NULL OR (x.attempted_at_ms,x.operation_id)<(SELECT attempted_at_ms,operation_id FROM '+
      'jill_work_reward_campaign_execution_status WHERE shop=? AND operation_id=?)) '+
      'ORDER BY x.attempted_at_ms DESC,x.operation_id DESC LIMIT 51')
      .bind(SHOP,search.trim().toLowerCase(),before,SHOP,before).all();
    if(!result.success)return {code:'source_unavailable'};
    const exceptions=result.results.slice(0,50);
    return {code:'ready',exceptions,next:result.results.length>50?exceptions.at(-1).operation_id:null};
  }catch{return {code:'source_unavailable'};}
}
