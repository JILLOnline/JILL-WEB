import {readWorkMerchantPermission} from './merchant-access.mjs';
import {workRewardJournalEnabled} from './work-reward-adjustment-journal.mjs';

const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MEMBER=/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/;
const label=(value,max)=>typeof value==='string'&&value.trim().length<=max?value.trim():'';

export function workRewardGiveawaysEnabled(env){
  return workRewardJournalEnabled(env)&&env.JILL_WORK_HQ_REWARD_GIVEAWAYS_ENABLED==='true';
}

export function workRewardGiveawayPointAwardsEnabled(env){
  return workRewardGiveawaysEnabled(env)&&env.JILL_WORK_REWARD_GIVEAWAY_CLAIMS_ENABLED==='true'&&
    env.JILL_WORK_REWARD_GIVEAWAY_POINT_AWARDS_ENABLED==='true';
}

export function workRewardGiveawayProductReceiptsEnabled(env){
  return workRewardGiveawaysEnabled(env)&&env.JILL_WORK_REWARD_GIVEAWAY_CLAIMS_ENABLED==='true'&&
    env.JILL_WORK_REWARD_GIVEAWAY_PRODUCT_RECEIPTS_ENABLED==='true';
}

async function owner(db,session,action,authorize){
  const grant=await authorize({db,session,action});
  return grant?.allowed===true&&grant.role==='owner'&&/^[1-9][0-9]{0,19}$/.test(grant.staffId)?
    String(grant.staffId):null;
}

export function workRewardGiveawayAutomaticDrawEnabled(env){
  return workRewardGiveawaysEnabled(env)&&env.JILL_WORK_REWARD_GIVEAWAY_PUBLICATION_ENABLED==='true'&&
    env.JILL_WORK_REWARD_GIVEAWAY_AUTOMATIC_DRAW_ENABLED==='true';
}

function drawStatement(db,id,time,automatic){
  const schedule=automatic?'AND EXISTS (SELECT 1 FROM jill_work_reward_giveaway_automatic_draw a '+
    'JOIN jill_work_reward_giveaway_publication p USING (giveaway_id) WHERE a.giveaway_id=g.id AND a.disabled_at IS NULL) ':'';
  return db.prepare('INSERT INTO jill_work_reward_giveaway_draw (giveaway_id,member_id,drawn_at) '+
    'SELECT e.giveaway_id,e.member_id,? FROM jill_work_reward_giveaway_entries e '+
    'JOIN jill_work_reward_giveaways g ON g.id=e.giveaway_id WHERE g.id=? AND g.closes_at<=? '+schedule+
    'AND NOT EXISTS (SELECT 1 FROM jill_work_reward_giveaway_draw WHERE giveaway_id=g.id) '+
    'ORDER BY random() LIMIT (SELECT winner_count FROM jill_work_reward_giveaways WHERE id=?)')
    .bind(time,id,time,id);
}

export async function runDueWorkRewardGiveawayDraws({db,enabled=false,now=Date.now}){
  if(!enabled)return {code:'not_enabled'};
  try{
    const at=now();
    const due=await db.prepare('SELECT g.id FROM jill_work_reward_giveaway_automatic_draw a '+
      'JOIN jill_work_reward_giveaway_publication p USING (giveaway_id) '+
      'JOIN jill_work_reward_giveaways g ON g.id=a.giveaway_id WHERE g.closes_at<=? AND a.disabled_at IS NULL '+
      'AND NOT EXISTS (SELECT 1 FROM jill_work_reward_giveaway_draw WHERE giveaway_id=g.id) '+
      'AND EXISTS (SELECT 1 FROM jill_work_reward_giveaway_entries WHERE giveaway_id=g.id) '+
      'ORDER BY g.closes_at,g.id LIMIT 25').bind(at).all();
    if(!due.success)return {code:'source_unavailable'};
    for(const row of due.results)await drawStatement(db,row.id,at,true).run();
    return {code:'processed',examined:due.results.length};
  }catch{return {code:'source_unavailable'};}
}

export async function listWorkRewardGiveaways({db,session,automaticDrawEnabled=false,pointAwardsEnabled=false,productReceiptsEnabled=false,authorize=readWorkMerchantPermission}){
  try{
    if(!await owner(db,session,'rewards.journal.read',authorize))return {code:'access_denied'};
    const result=await db.prepare('SELECT g.*,(SELECT COUNT(*) FROM jill_work_reward_giveaway_entries e '+
      'WHERE e.giveaway_id=g.id) AS entries FROM jill_work_reward_giveaways g ORDER BY g.closes_at DESC,g.id LIMIT 100').all();
    if(!result.success)return {code:'source_unavailable'};
    const rows=result.results;
    const config=automaticDrawEnabled?await db.prepare(
      'SELECT giveaway_id,disabled_at FROM jill_work_reward_giveaway_automatic_draw'
    ).all():null;
    if(config&&!config.success)return {code:'source_unavailable'};
    const scheduling=new Map(config?.results.map(row=>[row.giveaway_id,row.disabled_at===null?'enabled':'disabled']));

    const awardColumns=pointAwardsEnabled?',p.operation_id,a.applied_at,c.claimed_at':'';
    const awardJoins=pointAwardsEnabled?'LEFT JOIN jill_work_reward_giveaway_claims c USING (giveaway_id,member_id) '+
      'LEFT JOIN jill_work_reward_giveaway_point_awards p USING (giveaway_id,member_id) '+
      "LEFT JOIN jill_work_reward_adjustment_applications a ON a.shop='jill-work.myshopify.com' AND a.operation_id=p.operation_id ":'';
    const productColumns=productReceiptsEnabled?',pr.order_id AS product_order_id':'';
    const productJoins=productReceiptsEnabled?
      'LEFT JOIN jill_work_reward_giveaway_product_receipts pr USING (giveaway_id,member_id) ':'';
    const draws=await db.prepare('SELECT d.giveaway_id,d.member_id,d.drawn_at,f.fulfilled_at'+awardColumns+productColumns+
      ' FROM jill_work_reward_giveaway_draw d '+
      'LEFT JOIN jill_work_reward_giveaway_fulfillment f USING (giveaway_id,member_id) '+awardJoins+productJoins+'WHERE d.giveaway_id IN '+
      '(SELECT id FROM jill_work_reward_giveaways ORDER BY closes_at DESC,id LIMIT 100) ORDER BY d.member_id').all();
    if(!draws.success)return {code:'source_unavailable'};
    const byId=new Map();
    for(const winner of draws.results){
      const winners=byId.get(winner.giveaway_id)??[];
      winners.push(winner);
      byId.set(winner.giveaway_id,winners);
    }
    return {code:'ready',giveaways:rows.map(row=>({...row,winners:byId.get(row.id)??[],automatic_draw:scheduling.get(row.id)??null}))};
  }catch{return {code:'source_unavailable'};}
}

export async function runWorkRewardGiveaway({
  db,session,input,verifyMember,publicationEnabled=false,automaticDrawEnabled=false,pointAwardsEnabled=false,productReceiptsEnabled=false,verifyProductOrder,authorize=readWorkMerchantPermission,now=Date.now,
}){
  const {id,action,member}=input??{};
  if(typeof id!=='string'||!ID.test(id)||!['create','enter','draw','fulfill','publish','enable_auto_draw','disable_auto_draw','queue_points','verify_product_order'].includes(action))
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
      if(!name||/[\u0000-\u001f\u007f]/.test(name)||!prize||!Number.isSafeInteger(opens)||opens<=0||!Number.isSafeInteger(closes)||closes<=opens||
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
    if(action==='enable_auto_draw'||action==='disable_auto_draw'){
      if(!automaticDrawEnabled)return {code:'access_denied'};
      const configured=()=>db.prepare('SELECT enabled_at,disabled_at FROM jill_work_reward_giveaway_automatic_draw WHERE giveaway_id=?')
        .bind(id).first();
      if(action==='disable_auto_draw'){
        await db.prepare('UPDATE jill_work_reward_giveaway_automatic_draw SET disabled_at=? '+
          'WHERE giveaway_id=? AND disabled_at IS NULL').bind(time,id).run();
        return {code:(await configured())?.disabled_at?'automatic_draw_disabled':'automatic_draw_unavailable'};
      }
      const previous=await configured();
      if(previous)return {code:previous.disabled_at?'automatic_draw_disabled':'automatic_draw_enabled'};
      await db.prepare('INSERT INTO jill_work_reward_giveaway_automatic_draw (giveaway_id,enabled_at,actor) '+
        'SELECT g.id,?,? FROM jill_work_reward_giveaways g JOIN jill_work_reward_giveaway_publication p ON p.giveaway_id=g.id '+
        'WHERE g.id=? AND g.closes_at>? ON CONFLICT DO NOTHING').bind(time,actor,id,time).run();
      const current=await configured();
      return {code:current?.disabled_at?'automatic_draw_disabled':current?'automatic_draw_enabled':'automatic_draw_unavailable'};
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
      await drawStatement(db,id,time,false).run();
      const winners=await db.prepare('SELECT member_id FROM jill_work_reward_giveaway_draw WHERE giveaway_id=? ORDER BY member_id')
        .bind(id).all();
      if(!winners.success)return {code:'unconfirmed'};
      return winners.results.length?{code:'drawn',winners:winners.results.map(entry=>entry.member_id)}:{code:'no_entries'};
    }
    if(typeof member!=='string'||!MEMBER.test(member))return {code:'winner_required'};
    const winner=await db.prepare('SELECT drawn_at FROM jill_work_reward_giveaway_draw WHERE giveaway_id=? AND member_id=?')
      .bind(id,member).first();
    if(!winner)return {code:'winner_required'};
    if(action==='verify_product_order'){
      if(!productReceiptsEnabled||row.prize_kind!=='product')return {code:'prize_execution_disabled'};
      const orderId=input.order_id;
      if(typeof orderId!=='string'||!/^gid:\/\/shopify\/Order\/[1-9][0-9]{0,19}$/.test(orderId))
        return {code:'invalid_order'};
      const receipt=()=>db.prepare('SELECT order_id FROM jill_work_reward_giveaway_product_receipts '+
        'WHERE giveaway_id=? AND member_id=?').bind(id,member).first();
      const existing=await receipt();
      if(existing)return {code:existing.order_id===orderId?'product_fulfilled':'operation_conflict'};
      const claim=await db.prepare('SELECT claimed_at FROM jill_work_reward_giveaway_claims WHERE giveaway_id=? AND member_id=?')
        .bind(id,member).first();
      if(!claim)return {code:'claim_required'};
      if(typeof verifyProductOrder!=='function'||await verifyProductOrder({orderId,memberId:member,variantId:row.prize_reference,notBefore:claim.claimed_at})!==true)
        return {code:'order_unverified'};
      if(await owner(db,session,'rewards.journal.write',authorize)!==actor)return {code:'access_denied'};
      await db.prepare('INSERT INTO jill_work_reward_giveaway_product_receipts '+
        '(giveaway_id,member_id,order_id,variant_id,verified_at,actor) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING')
        .bind(id,member,orderId,row.prize_reference,now(),actor).run();
      const saved=await receipt();
      return {code:saved?.order_id===orderId?'product_fulfilled':'operation_conflict'};
    }
    if(action==='queue_points'){
      if(!pointAwardsEnabled||row.prize_kind!=='points')return {code:'prize_execution_disabled'};
      const award=()=>db.prepare('SELECT operation_id FROM jill_work_reward_giveaway_point_awards WHERE giveaway_id=? AND member_id=?')
        .bind(id,member).first();
      const existing=await award();
      if(existing)return {code:'points_queued',operation_id:existing.operation_id};
      const operation='jill:work:reward:'+crypto.randomUUID();
      await db.prepare('INSERT INTO jill_work_reward_giveaway_point_awards '+
        '(giveaway_id,member_id,operation_id,points,actor,queued_at) '+
        'SELECT g.id,c.member_id,?,CAST(g.prize_reference AS INTEGER),?,? FROM jill_work_reward_giveaway_claims c '+
        "JOIN jill_work_reward_giveaways g ON g.id=c.giveaway_id WHERE g.id=? AND c.member_id=? AND g.prize_kind='points' "+
        'ON CONFLICT DO NOTHING').bind(operation,actor,time,id,member).run();
      const saved=await award();
      return saved?{code:'points_queued',operation_id:saved.operation_id}:{code:'claim_required'};
    }
    if(row.prize_kind!=='manual')return {code:'prize_execution_disabled'};
    await db.prepare('INSERT INTO jill_work_reward_giveaway_fulfillment (giveaway_id,member_id,fulfilled_at,actor) '+
      'VALUES (?,?,?,?) ON CONFLICT DO NOTHING').bind(id,member,time,actor).run();
    return {code:'fulfilled'};
  }catch{return {code:'unconfirmed'};}
}

/** @param {{db:any,session?:any,giveawayId:string,before?:string|null,claimsEnabled?:boolean,authorize?:typeof readWorkMerchantPermission}} options */
export async function readWorkRewardGiveawayEntries({db,session,giveawayId,before=null,claimsEnabled=false,authorize=readWorkMerchantPermission}){
  if(!ID.test(giveawayId)||(before!==null&&!MEMBER.test(before)))return {code:'invalid_filter'};
  try{
    if(!await owner(db,session,'rewards.journal.read',authorize))return {code:'access_denied'};
    const claimColumn=claimsEnabled?',c.claimed_at':'';
    const claimJoin=claimsEnabled?'LEFT JOIN jill_work_reward_giveaway_claims c USING (giveaway_id,member_id) ':'';
    const result=await db.prepare('SELECT e.member_id,e.entered_at,d.drawn_at,f.fulfilled_at'+claimColumn+' FROM '+
      'jill_work_reward_giveaway_entries e LEFT JOIN jill_work_reward_giveaway_draw d USING (giveaway_id,member_id) '+
      'LEFT JOIN jill_work_reward_giveaway_fulfillment f USING (giveaway_id,member_id) '+claimJoin+
      'WHERE e.giveaway_id=? AND (? IS NULL OR e.member_id>?) ORDER BY e.member_id LIMIT 51')
      .bind(giveawayId,before,before).all();
    if(!result.success)return {code:'source_unavailable'};
    const entries=result.results.slice(0,50);
    return {code:'ready',entries,next:result.results.length>50?entries.at(-1).member_id:null};
  }catch{return {code:'source_unavailable'};}
}
