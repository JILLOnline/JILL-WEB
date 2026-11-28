import {readWorkMerchantPermission} from './merchant-access.mjs';
import {workRewardJournalEnabled} from './work-reward-adjustment-journal.mjs';

const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MEMBER=/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/;
const label=(value,max)=>typeof value==='string'&&value.trim().length<=max?value.trim():'';

export function workRewardGiveawaysEnabled(env){
  return workRewardJournalEnabled(env)&&env.JILL_WORK_HQ_REWARD_GIVEAWAYS_ENABLED==='true';
}

async function owner(db,session,action,authorize){
  const grant=await authorize({db,session,action});
  return grant?.allowed===true&&grant.role==='owner'&&/^[1-9][0-9]{0,19}$/.test(grant.staffId)?
    String(grant.staffId):null;
}

export async function listWorkRewardGiveaways({db,session,authorize=readWorkMerchantPermission}){
  try{
    if(!await owner(db,session,'rewards.journal.read',authorize))return {code:'access_denied'};
    const result=await db.prepare('SELECT g.*,(SELECT COUNT(*) FROM jill_work_reward_giveaway_entries e '+
      'WHERE e.giveaway_id=g.id) AS entries FROM jill_work_reward_giveaways g ORDER BY g.closes_at DESC,g.id LIMIT 100').all();
    if(!result.success)return {code:'source_unavailable'};
    return {code:'ready',giveaways:result.results};
  }catch{return {code:'source_unavailable'};}
}

export async function runWorkRewardGiveaway({
  db,session,input,verifyMember,authorize=readWorkMerchantPermission,now=Date.now,
}){
  const {id,action,member}=input??{};
  if(typeof id!=='string'||!ID.test(id)||!['create','enter','draw','fulfill'].includes(action))
    return {code:'invalid_giveaway'};
  try{
    const actor=await owner(db,session,'rewards.journal.write',authorize);
    if(!actor)return {code:'access_denied'};
    const read=()=>db.prepare('SELECT * FROM jill_work_reward_giveaways WHERE id=?').bind(id).first();
    const time=now();
    const row=await read();
    if(action==='create'){
      const name=label(input.name,100),prize=label(input.prize,240),closes=input.closes_at;
      if(!name||!prize||!Number.isSafeInteger(closes))return {code:'invalid_giveaway'};
      const matches=record=>record.actor===actor&&record.name===name&&record.prize===prize&&record.closes_at===closes;
      if(row)return {code:matches(row)?'created':'operation_conflict'};
      if(closes<=time)return {code:'invalid_giveaway'};
      await db.prepare('INSERT INTO jill_work_reward_giveaways (id,name,prize,closes_at,actor) VALUES (?,?,?,?,?) '+
        'ON CONFLICT DO NOTHING').bind(id,name,prize,closes,actor).run();
      return {code:matches(await read())?'created':'operation_conflict'};
    }
    if(!row)return {code:'invalid_giveaway'};
    if(action==='enter'){
      if(typeof member!=='string'||!MEMBER.test(member))return {code:'member_unverified'};
      const entrant=()=>db.prepare('SELECT entered_at FROM jill_work_reward_giveaway_entries WHERE giveaway_id=? AND member_id=?')
        .bind(id,member).first();
      if(await entrant())return {code:'entered'};
      if(row.closes_at<=time)return {code:'entry_closed'};
      if(typeof verifyMember!=='function'||!await verifyMember(member))return {code:'member_unverified'};
      if(await owner(db,session,'rewards.journal.write',authorize)!==actor)return {code:'access_denied'};
      await db.prepare('INSERT INTO jill_work_reward_giveaway_entries (giveaway_id,member_id,entered_at) '+
        'SELECT id,?,? FROM jill_work_reward_giveaways WHERE id=? AND closes_at>? AND winner IS NULL ON CONFLICT DO NOTHING')
        .bind(member,now(),id,now()).run();
      return {code:await entrant()?'entered':'entry_closed'};
    }
    if(action==='draw'){
      if(row.winner)return {code:'drawn',winner:row.winner};
      if(row.closes_at>time)return {code:'still_open'};
      await db.prepare('UPDATE jill_work_reward_giveaways SET drawn_at=?, winner=(SELECT e.member_id FROM '+
        'jill_work_reward_giveaway_entries e WHERE e.giveaway_id=? ORDER BY random() LIMIT 1) '+
        'WHERE id=? AND winner IS NULL AND closes_at<=? AND EXISTS (SELECT 1 FROM '+
        'jill_work_reward_giveaway_entries WHERE giveaway_id=?)').bind(time,id,id,time,id).run();
      const winner=(await read()).winner;
      return winner?{code:'drawn',winner}:{code:'no_entries'};
    }
    if(!row.winner)return {code:'winner_required'};
    await db.prepare('UPDATE jill_work_reward_giveaways SET fulfilled_at=? WHERE id=? AND fulfilled_at IS NULL AND winner IS NOT NULL')
      .bind(time,id).run();
    return {code:'fulfilled'};
  }catch{return {code:'unconfirmed'};}
}
