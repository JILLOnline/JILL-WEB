import {readWorkMerchantPermission} from './merchant-access.mjs';

const SHOP='jill-work.myshopify.com';
const MEMBER=/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/;
const OPERATION=/^jill:work:reward:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const MAX_REVISION=2147483647;
const MAX_HISTORY=50;

const columns='operation_id,member_id,revision,delta,reason,actor_staff_id,created_at_ms,reverses';
const normalizeReason=reason=>typeof reason==='string'?reason.trim():'';
const output=(code,extra={})=>({code,...extra});

/** @param {{JILL_WORK_HOST_STAGE?:string,JILL_WORK_HQ_REWARD_JOURNAL_ENABLED?:string}} env */
export function workRewardJournalEnabled(env){
  return env.JILL_WORK_HOST_STAGE==='canary'&&env.JILL_WORK_HQ_REWARD_JOURNAL_ENABLED==='true';
}

async function owner({db,session,enabled,authorize},action){
  if(enabled!==true)return null;
  const grant=await authorize({db,session,action});
  const actor=String(grant?.staffId??'');
  return grant?.allowed===true&&grant.role==='owner'&&/^[1-9][0-9]{0,19}$/.test(actor)?actor:null;
}

function receipt(db,operationId){
  return db.prepare('SELECT '+columns+' FROM jill_work_reward_adjustments WHERE shop=? AND operation_id=?')
    .bind(SHOP,operationId).first();
}

/** The canonical wallet is not written by this command. */
export async function recordWorkRewardAdjustment({
  db,session,enabled=false,authorize=readWorkMerchantPermission,verifyMember,now=Date.now,input,
}){
  if(enabled!==true)return output('not_enabled');
  const member=input?.member_id;
  const operation=input?.operation_id;
  const revision=input?.expected_revision;
  const delta=input?.delta;
  const reason=normalizeReason(input?.reason);
  const reverses=input?.reverses??null;
  if(typeof member!=='string'||!MEMBER.test(member)||typeof operation!=='string'||!OPERATION.test(operation)||
     !Number.isSafeInteger(revision)||revision<0||revision>=MAX_REVISION||
     !Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>MAX_REVISION||
     !reason||reason.length>240||/[\u0000-\u001f\u007f]/.test(reason)||
     (reverses!==null&&(typeof reverses!=='string'||!OPERATION.test(reverses)||reverses===operation)))
    return output('invalid_adjustment');

  try{
    const context={db,session,enabled,authorize};
    const actor=await owner(context,'rewards.journal.write');
    if(!actor)return output('access_denied');
    const matching=row=>row?.member_id===member&&row.revision===revision+1&&
      row.delta===delta&&row.reason===reason&&row.actor_staff_id===actor&&row.reverses===reverses;
    const original=await receipt(db,operation);
    if(original)return matching(original)?output('already_recorded',{receipt:original}):output('operation_conflict');
    if(typeof verifyMember!=='function'||await verifyMember(member)!==true)
      return output('member_unverified');
    if(await owner(context,'rewards.journal.write')!==actor)return output('access_denied');
    const createdAt=now();
    if(!Number.isSafeInteger(createdAt)||createdAt<=0)return output('unconfirmed');

    // One atomic insert compares the member's current journal revision.
    // A duplicate operation or competing revision cannot append a second row.
    const validReversal='EXISTS(SELECT 1 FROM jill_work_reward_adjustments original '+
      'JOIN jill_work_reward_adjustment_applications applied ON applied.shop=original.shop '+
      'AND applied.operation_id=original.operation_id WHERE original.shop=? AND original.operation_id=? '+
      'AND original.member_id=? AND original.reverses IS NULL AND original.delta=-?)';
    const reversalBindings=reverses===null?[]:[SHOP,reverses,member,delta];
    await db.prepare('INSERT INTO jill_work_reward_adjustments ('+columns+',shop) '+
      'SELECT ?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM jill_work_reward_adjustments '+
      'WHERE shop=? AND member_id=?),0)=?'+(reverses===null?'':' AND '+validReversal)+' ON CONFLICT DO NOTHING')
      .bind(operation,member,revision+1,delta,reason,actor,createdAt,reverses,SHOP,SHOP,member,revision,
        ...reversalBindings).run();
    const saved=await receipt(db,operation);
    if(saved)return matching(saved)?output('recorded',{receipt:saved}):output('operation_conflict');
    const head=await db.prepare('SELECT MAX(revision) AS revision FROM jill_work_reward_adjustments WHERE shop=? AND member_id=?')
      .bind(SHOP,member).first();
    if((head?.revision??0)!==revision)return output('stale_revision');
    if(reverses!==null)return output('invalid_reversal');
    return output('unconfirmed');
  }catch{
    return output('unconfirmed');
  }
}

/** Owner-only descending history. Cursor is the oldest revision in the preceding page. */
export async function readWorkRewardAdjustmentHistory({
  db,session,enabled=false,authorize=readWorkMerchantPermission,memberId,before=MAX_REVISION+1,
}){
  if(enabled!==true)return output('not_enabled');
  if(typeof memberId!=='string'||!MEMBER.test(memberId)||
     !Number.isSafeInteger(before)||before<1||before>MAX_REVISION+1)
    return output('invalid_history');
  try{
    if(!await owner({db,session,enabled,authorize},'rewards.journal.read'))return output('access_denied');
    const data=await db.prepare('SELECT '+columns.split(',').map(column=>'j.'+column).join(',')+
      ',a.balance_after,a.applied_at,EXISTS(SELECT 1 FROM jill_work_reward_adjustments r '+
      'WHERE r.shop=j.shop AND r.reverses=j.operation_id) AS has_reversal FROM jill_work_reward_adjustments j '+
      'LEFT JOIN jill_work_reward_adjustment_applications a ON a.shop=j.shop AND a.operation_id=j.operation_id '+
      'WHERE j.shop=? AND j.member_id=? AND j.revision<? ORDER BY j.revision DESC LIMIT ?')
      .bind(SHOP,memberId,before,MAX_HISTORY+1).all();
    if(data?.success!==true||!Array.isArray(data.results))return output('source_unavailable');
    const entries=data.results.slice(0,MAX_HISTORY);
    const head=await db.prepare('SELECT MAX(revision) AS revision FROM jill_work_reward_adjustments WHERE shop=? AND member_id=?')
      .bind(SHOP,memberId).first();
    return output('ready',{entries,latest_revision:head?.revision??0,
      next_before:data.results.length>MAX_HISTORY?entries.at(-1).revision:null});
  }catch{
    return output('source_unavailable');
  }
}

/** Send an exact stored journal entry to the canonical wallet once. */
export async function executeWorkRewardAdjustment({
  db,session,enabled=false,authorize=readWorkMerchantPermission,operationId,applyWallet,
}){
  if(enabled!==true)return output('wallet_not_enabled');
  if(typeof operationId!=='string'||!OPERATION.test(operationId)||typeof applyWallet!=='function')
    return output('invalid_adjustment');
  try{
    const actor=await owner({db,session,enabled,authorize},'rewards.journal.write');
    if(!actor)return output('access_denied');
    const entry=await receipt(db,operationId);
    if(!entry||entry.actor_staff_id!==actor)return output('access_denied');
    const readApplied=()=>db.prepare('SELECT balance_after,applied_at FROM '+
      'jill_work_reward_adjustment_applications WHERE shop=? AND operation_id=?')
      .bind(SHOP,operationId).first();
    const previous=await readApplied();
    if(previous)return output('already_applied',{application:previous});
    if(await owner({db,session,enabled,authorize},'rewards.journal.write')!==actor)return output('access_denied');
    const result=await applyWallet(entry);
    if(!['applied','already_applied'].includes(result?.code))return output(result?.code??'unconfirmed');
    if(!Number.isSafeInteger(result.balance_after)||result.balance_after<0||
       typeof result.applied_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(result.applied_at))
      return output('unconfirmed');
    await db.prepare('INSERT INTO jill_work_reward_adjustment_applications '+
      '(shop,operation_id,balance_after,applied_at) VALUES (?,?,?,?) ON CONFLICT DO NOTHING')
      .bind(SHOP,operationId,result.balance_after,result.applied_at).run();
    const saved=await readApplied();
    if(saved?.balance_after!==result.balance_after||saved.applied_at!==result.applied_at)
      return output('unconfirmed');
    return output(result.code,{application:saved});
  }catch{return output('unconfirmed');}
}
