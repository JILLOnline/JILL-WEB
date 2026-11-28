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
    const rows=result.results;
    const draws=await db.prepare('SELECT d.giveaway_id,d.member_id,d.drawn_at,f.fulfilled_at FROM jill_work_reward_giveaway_draw d '+
      'LEFT JOIN jill_work_reward_giveaway_fulfillment f USING (giveaway_id,member_id) WHERE d.giveaway_id IN '+
      '(SELECT id FROM jill_work_reward_giveaways ORDER BY closes_at DESC,id LIMIT 100) ORDER BY d.member_id').all();
    if(!draws.success)return {code:'source_unavailable'};
    const byId=new Map();
    for(const winner of draws.results){
      const winners=byId.get(winner.giveaway_id)??[];
      winners.push(winner);
      byId.set(winner.giveaway_id,winners);
    }
    return {code:'ready',giveaways:rows.map(row=>({...row,winners:byId.get(row.id)??[]}))};
  }catch{return {code:'source_unavailable'};}
}

export async function runWorkRewardGiveaway({
  db,session,input,verifyMember,publicationEnabled=false,authorize=readWorkMerchantPermission,now=Date.now,
}){
  const {id,action,member}=input??{};
  if(typeof id!=='string'||!ID.test(id)||!['create','enter','draw','fulfill','publish'].includes(action))
    return {code:'invalid_giveaway'};
  try{
    const actor=await owner(db,session,'rewards.journal.write',authorize);
    if(!actor)return {code:'access_denied'};
    const read=()=>db.prepare('SELECT * FROM jill_work_reward_giveaways WHERE id=?').bind(id).first();
    const time=now();
    const row=await read();
    if(action==='create'){
      const name=label(input.name,100),prize=label(input.prize,240),closes=input.closes_at;
      const opens=input.opens_at??row?.opens_at??time;
      const requiredTag=label(input.required_tag??'',100);
      const winnerCount=input.winner_count??1;
      const prizeKind=input.prize_kind??'manual';
      const reference=input.prize_reference??'';
      const validReference=prizeKind==='manual'?reference==='':prizeKind==='points'?(
        typeof reference==='string'&&/^[1-9][0-9]{0,5}$/.test(reference)
      ):prizeKind==='product'&&typeof reference==='string'&&/^gid:\/\/shopify\/ProductVariant\/[1-9][0-9]{0,19}$/.test(reference);
      if(!name||!prize||!Number.isSafeInteger(opens)||opens<=0||!Number.isSafeInteger(closes)||closes<=opens||
        typeof (input.required_tag??'')!=='string'||(input.required_tag??'').trim().length>100||
        !Number.isInteger(winnerCount)||winnerCount<1||winnerCount>20||!validReference)return {code:'invalid_giveaway'};
      const matches=record=>record?.actor===actor&&record.name===name&&record.prize===prize&&record.closes_at===closes&&
        record.opens_at===opens&&record.required_tag===requiredTag&&record.winner_count===winnerCount&&
        record.prize_kind===prizeKind&&record.prize_reference===reference;
      if(row)return {code:matches(row)?'created':'operation_conflict'};
      if(closes<=time)return {code:'invalid_giveaway'};
      await db.prepare('INSERT INTO jill_work_reward_giveaways (id,name,prize,opens_at,closes_at,actor,required_tag,'+
        'winner_count,prize_kind,prize_reference) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING')
        .bind(id,name,prize,opens,closes,actor,requiredTag,winnerCount,prizeKind,reference).run();
      return {code:matches(await read())?'created':'operation_conflict'};
    }
    if(!row)return {code:'invalid_giveaway'};
    if(action==='publish'){
      if(!publicationEnabled)return {code:'access_denied'};
      const published=()=>db.prepare('SELECT published_at FROM jill_work_reward_giveaway_publication WHERE giveaway_id=?').bind(id).first();
      if(await published())return {code:'published'};
      if(row.required_tag||row.closes_at<=time)return {code:'publication_unavailable'};
      await db.prepare('INSERT INTO jill_work_reward_giveaway_publication (giveaway_id,published_at,actor) '+
        'VALUES (?,?,?) ON CONFLICT DO NOTHING').bind(id,time,actor).run();
      return await published()?{code:'published'}:{code:'unconfirmed'};
    }
    if(action==='enter'){
      if(typeof member!=='string'||!MEMBER.test(member))return {code:'member_unverified'};
      const entrant=()=>db.prepare('SELECT entered_at FROM jill_work_reward_giveaway_entries WHERE giveaway_id=? AND member_id=?')
        .bind(id,member).first();
      if(await entrant())return {code:'entered'};
      if(row.opens_at>time)return {code:'entry_not_open'};
      if(row.closes_at<=time)return {code:'entry_closed'};
      const eligibility=typeof verifyMember==='function'?await verifyMember(member):null;
      if(eligibility!==true&&!Array.isArray(eligibility))return {code:'member_unverified'};
      if(row.required_tag&&(!Array.isArray(eligibility)||!eligibility.some(tag=>
        typeof tag==='string'&&tag.toLowerCase()===row.required_tag.toLowerCase())))return {code:'ineligible'};
      if(await owner(db,session,'rewards.journal.write',authorize)!==actor)return {code:'access_denied'};
      await db.prepare('INSERT INTO jill_work_reward_giveaway_entries (giveaway_id,member_id,entered_at) '+
        'SELECT id,?,? FROM jill_work_reward_giveaways WHERE id=? AND opens_at<=? AND closes_at>? AND NOT EXISTS '+
        '(SELECT 1 FROM jill_work_reward_giveaway_draw WHERE giveaway_id=?) ON CONFLICT DO NOTHING')
        .bind(member,time,id,time,now(),id).run();
      return {code:await entrant()?'entered':'entry_closed'};
    }
    if(action==='draw'){
      if(row.closes_at>time)return {code:'still_open'};
      await db.prepare('INSERT INTO jill_work_reward_giveaway_draw (giveaway_id,member_id,drawn_at) '+
        'SELECT e.giveaway_id,e.member_id,? FROM jill_work_reward_giveaway_entries e WHERE e.giveaway_id=? '+
        'AND NOT EXISTS (SELECT 1 FROM jill_work_reward_giveaway_draw WHERE giveaway_id=?) '+
        'ORDER BY random() LIMIT ?').bind(time,id,id,row.winner_count).run();
      const winners=await db.prepare('SELECT member_id FROM jill_work_reward_giveaway_draw WHERE giveaway_id=? ORDER BY member_id')
        .bind(id).all();
      if(!winners.success)return {code:'unconfirmed'};
      return winners.results.length?{code:'drawn',winners:winners.results.map(entry=>entry.member_id)}:{code:'no_entries'};
    }
    if(typeof member!=='string'||!MEMBER.test(member))return {code:'winner_required'};
    const winner=await db.prepare('SELECT drawn_at FROM jill_work_reward_giveaway_draw WHERE giveaway_id=? AND member_id=?')
      .bind(id,member).first();
    if(!winner)return {code:'winner_required'};
    if(row.prize_kind!=='manual')return {code:'prize_execution_disabled'};
    await db.prepare('INSERT INTO jill_work_reward_giveaway_fulfillment (giveaway_id,member_id,fulfilled_at,actor) '+
      'VALUES (?,?,?,?) ON CONFLICT DO NOTHING').bind(id,member,time,actor).run();
    return {code:'fulfilled'};
  }catch{return {code:'unconfirmed'};}
}
