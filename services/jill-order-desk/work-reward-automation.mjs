import {readWorkMerchantPermission} from './merchant-access.mjs';
import {workRewardJournalEnabled} from './work-reward-adjustment-journal.mjs';
import {runDueWorkRewardGiveawayDraws} from './work-reward-giveaways.mjs';

const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const reportSql='SELECT r.*,s.outcome,s.examined,s.finished_at FROM jill_work_reward_automation_runs r '+
  'LEFT JOIN jill_work_reward_automation_results s ON s.run_id=r.id ';
const retryAfter=300_000;

export function workRewardAutomationEnabled(env){
  return workRewardJournalEnabled(env)&&env.JILL_WORK_HQ_REWARD_AUTOMATION_HISTORY_ENABLED==='true';
}

async function owner(db,session,action,authorize){
  const grant=await authorize({db,session,action});
  return grant?.allowed===true&&grant.role==='owner'&&/^[1-9][0-9]{0,19}$/.test(grant.staffId)?
    String(grant.staffId):null;
}

async function run({db,id,actor=null,retryOf=null,now,process}){
  try{
    const at=now();
    if(retryOf){
      await db.prepare("INSERT INTO jill_work_reward_automation_runs SELECT ?,'giveaway_draw','retry',?,r.id,? "+
        'FROM jill_work_reward_automation_runs r LEFT JOIN jill_work_reward_automation_results s ON s.run_id=r.id '+
        "WHERE r.id=? AND (s.outcome='source_unavailable' OR (s.outcome IS NULL AND r.started_at<=?)) ON CONFLICT DO NOTHING")
        .bind(id,actor,at,retryOf,at-retryAfter).run();
    }else{
      await db.prepare("INSERT INTO jill_work_reward_automation_runs VALUES (?,'giveaway_draw','schedule',NULL,NULL,?)")
        .bind(id,at).run();
    }
    const saved=await db.prepare(reportSql+' WHERE r.id=?').bind(id).first();
    if(!saved||saved.actor!==actor||saved.retry_of!==retryOf)return {code:'retry_unavailable'};
    if(saved.outcome==='processed' || saved.outcome==='source_unavailable')return {code:saved.outcome};
    const result=await process({db,enabled:true,now});
    const outcome=result?.code==='processed'?'processed':'source_unavailable';
    await db.prepare('INSERT INTO jill_work_reward_automation_results VALUES (?,?,?,?) ON CONFLICT DO NOTHING')
      .bind(id,outcome,result?.examined??null,now()).run();
    const final=await db.prepare('SELECT outcome FROM jill_work_reward_automation_results WHERE run_id=?').bind(id).first();
    return {code:final?.outcome??'unconfirmed'};
  }catch{return {code:'unconfirmed'};}
}

export function runScheduledWorkRewardAutomation({db,now=Date.now,process=runDueWorkRewardGiveawayDraws}){
  return run({db,id:crypto.randomUUID(),now,process});
}

export async function retryWorkRewardAutomation({db,session,input,enabled=false,now=Date.now,
  authorize=readWorkMerchantPermission,process=runDueWorkRewardGiveawayDraws}){
  if(!enabled)return {code:'not_enabled'};
  const {id,retry_of}=input??{};
  if(typeof id!=='string'||typeof retry_of!=='string'||!ID.test(id)||!ID.test(retry_of)||id===retry_of)
    return {code:'invalid_operation'};
  try{
    const actor=await owner(db,session,'rewards.journal.write',authorize);
    if(!actor)return {code:'access_denied'};
    return await run({db,id,actor,retryOf:retry_of,now,process});
  }catch{return {code:'unconfirmed'};}
}

/** @param {{db:any,session?:any,now?:()=>number,authorize?:typeof readWorkMerchantPermission,search?:string,status?:string,beforeId?:string|null}} options */
export async function readWorkRewardAutomation({db,session,now=Date.now,authorize=readWorkMerchantPermission,
  search='',status='all',beforeId=null}){
  if(typeof search!=='string'||search.length>100||
    !['all','processed','source_unavailable','interrupted','running'].includes(status)||
    (beforeId!==null&&(typeof beforeId!=='string'||!ID.test(beforeId))))return {code:'invalid_filter'};
  try{
    if(!await owner(db,session,'rewards.journal.read',authorize))return {code:'access_denied'};
    const term=search.trim().toLowerCase();
    const time=now();
    const cutoff=time-retryAfter;
    const state="CASE WHEN s.outcome IS NOT NULL THEN s.outcome WHEN r.started_at<=? THEN 'interrupted' ELSE 'running' END";
    const logs=await db.prepare(reportSql+
      "WHERE (?='all' OR ("+state+")=?) AND (?='' OR instr(lower(r.id||' '||r.job||' '||r.source||' '||"+
      "COALESCE(r.retry_of,'')),?)>0 OR instr('giveaway drawing',?)>0) "+
      'AND (? IS NULL OR (r.started_at,r.id)<(SELECT started_at,id FROM jill_work_reward_automation_runs WHERE id=?)) '+
      'ORDER BY r.started_at DESC,r.id DESC LIMIT 101').bind(status,cutoff,status,term,term,term,beforeId,beforeId).all();
    if(!logs.success)return {code:'source_unavailable'};
    const rows=logs.results.slice(0,100);
    const eligible=rows.filter(row=>row.outcome==='source_unavailable'||(row.outcome===null&&row.started_at<=cutoff));
    const retried=new Set();
    for(let offset=0;offset<eligible.length;offset+=25){
      const ids=eligible.slice(offset,offset+25).map(row=>row.id);
      const result=await db.prepare('SELECT retry_of FROM jill_work_reward_automation_runs WHERE retry_of IN ('+
        ids.map(()=>'?').join(',')+')').bind(...ids).all();
      if(!result.success)return {code:'source_unavailable'};
      for(const entry of result.results)retried.add(entry.retry_of);
    }
    return {code:'ready',search,status,next:logs.results.length>100?rows.at(-1).id:null,
      runs:rows.map(row=>({...row,
        interrupted:row.outcome===null&&row.started_at<=cutoff,
        retryable:!retried.has(row.id)&&(row.outcome==='source_unavailable'||
          (row.outcome===null&&row.started_at<=cutoff)),
      }))};
  }catch{return {code:'source_unavailable'};}
}
