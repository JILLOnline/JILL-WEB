import {readWorkMerchantPermission} from './merchant-access.mjs';

const SHOP='jill-work.myshopify.com';
const MEMBER=/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/;
const OPERATION=/^jill:work:reward:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const MAX_REVISION=2147483647;
const MAX_HISTORY=50;

const columns='operation_id,member_id,revision,delta,reason,actor_staff_id,created_at_ms';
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
  if(typeof member!=='string'||!MEMBER.test(member)||typeof operation!=='string'||!OPERATION.test(operation)||
     !Number.isSafeInteger(revision)||revision<0||revision>=MAX_REVISION||
     !Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>MAX_REVISION||
     !reason||reason.length>240||/[\u0000-\u001f\u007f]/.test(reason))
    return output('invalid_adjustment');

  try{
    const context={db,session,enabled,authorize};
    const actor=await owner(context,'rewards.journal.write');
    if(!actor)return output('access_denied');
    const matching=row=>row?.member_id===member&&row.revision===revision+1&&
      row.delta===delta&&row.reason===reason&&row.actor_staff_id===actor;
    const original=await receipt(db,operation);
    if(original)return matching(original)?output('already_recorded',{receipt:original}):output('operation_conflict');
    if(typeof verifyMember!=='function'||await verifyMember(member)!==true)
      return output('member_unverified');
    if(await owner(context,'rewards.journal.write')!==actor)return output('access_denied');
    const createdAt=now();
    if(!Number.isSafeInteger(createdAt)||createdAt<=0)return output('unconfirmed');

    // One atomic insert compares the member's current journal revision.
    // A duplicate operation or competing revision cannot append a second row.
    await db.prepare('INSERT INTO jill_work_reward_adjustments ('+columns+',shop) '+
      'SELECT ?,?,?,?,?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM jill_work_reward_adjustments '+
      'WHERE shop=? AND member_id=?),0)=? ON CONFLICT DO NOTHING')
      .bind(operation,member,revision+1,delta,reason,actor,createdAt,SHOP,SHOP,member,revision).run();
    const saved=await receipt(db,operation);
    if(saved)return matching(saved)?output('recorded',{receipt:saved}):output('operation_conflict');
    const head=await db.prepare('SELECT MAX(revision) AS revision FROM jill_work_reward_adjustments WHERE shop=? AND member_id=?')
      .bind(SHOP,member).first();
    return output((head?.revision??0)!==revision?'stale_revision':'unconfirmed');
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
    const data=await db.prepare('SELECT '+columns+' FROM jill_work_reward_adjustments '+
      'WHERE shop=? AND member_id=? AND revision<? ORDER BY revision DESC LIMIT ?')
      .bind(SHOP,memberId,before,MAX_HISTORY+1).all();
    if(data?.success!==true||!Array.isArray(data.results))return output('source_unavailable');
    const entries=data.results.slice(0,MAX_HISTORY);
    return output('ready',{entries,next_before:data.results.length>MAX_HISTORY?entries.at(-1).revision:null});
  }catch{
    return output('source_unavailable');
  }
}
