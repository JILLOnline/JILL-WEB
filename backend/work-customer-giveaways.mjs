import {verifyWorkCustomerAccountSession} from './customer-account-work-session.mjs';

const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff',
  'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS',
  'access-control-allow-headers':'Authorization, Content-Type'};
const reply=(status,code,extra={})=>Response.json({ok:status===200,code,...extra},{status,headers});

async function readCommand(request){
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return null;
  const reader=request.body?.getReader();
  if(!reader)return null;
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,body='';
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>512){await reader.cancel();return null;}
      body+=decoder.decode(value,{stream:true});
    }
    const input=JSON.parse(body+decoder.decode());
    if(input?.action==='list'&&Object.keys(input).length===1)return input;
    return input?.action==='enter'&&Object.keys(input).length===2&&typeof input.id==='string'&&ID.test(input.id)?input:null;
  }catch{return null;}
  finally{reader.releaseLock();}
}

export async function handleWorkCustomerGiveaways({request,enabled=false,shopifyAppSecret,db,now=Date.now}={}){
  if(!enabled)return reply(503,'not_connected');
  if(request?.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request?.method!=='POST')return reply(405,'method_not_allowed');
  let member;
  try{
    const authorization=request.headers.get('authorization')??'';
    if(!authorization.startsWith('Bearer '))return reply(401,'unauthenticated');
    member=verifyWorkCustomerAccountSession(authorization.slice(7),{appSecret:shopifyAppSecret,now}).customerGid;
  }catch{return reply(401,'unauthenticated');}
  const input=await readCommand(request);
  if(!input)return reply(400,'invalid_request');
  try{
    if(input.action==='enter'){
      const entry=()=>db.prepare('SELECT entered_at FROM jill_work_reward_giveaway_entries WHERE giveaway_id=? AND member_id=?')
        .bind(input.id,member).first();
      // Replay is tied to the verified body-independent identity, including after cutoff.
      const existing=await entry();
      if(existing)return reply(200,'entered',{customer_id:member,id:input.id,entered_at:existing.entered_at});
      const at=now();
      await db.prepare('INSERT INTO jill_work_reward_giveaway_entries (giveaway_id,member_id,entered_at) '+
        'SELECT g.id,?,? FROM jill_work_reward_giveaways g JOIN jill_work_reward_giveaway_publication p ON p.giveaway_id=g.id '+
        "WHERE g.id=? AND g.opens_at<=? AND g.closes_at>? AND g.required_tag='' ON CONFLICT DO NOTHING")
        .bind(member,at,input.id,at,at).run();
      const saved=await entry();
      return saved?reply(200,'entered',{customer_id:member,id:input.id,entered_at:saved.entered_at}):reply(409,'entry_unavailable');
    }
    const at=now();
    const result=await db.prepare('SELECT g.id,g.name,g.prize,g.opens_at,g.closes_at,e.entered_at,d.drawn_at,f.fulfilled_at '+
      'FROM jill_work_reward_giveaway_publication p JOIN jill_work_reward_giveaways g ON g.id=p.giveaway_id '+
      'LEFT JOIN jill_work_reward_giveaway_entries e ON e.giveaway_id=g.id AND e.member_id=? '+
      'LEFT JOIN jill_work_reward_giveaway_draw d ON d.giveaway_id=e.giveaway_id AND d.member_id=e.member_id '+
      'LEFT JOIN jill_work_reward_giveaway_fulfillment f ON f.giveaway_id=d.giveaway_id AND f.member_id=d.member_id '+
      "WHERE (g.required_tag='' AND g.closes_at>?) OR e.entered_at IS NOT NULL ORDER BY g.closes_at DESC,g.id LIMIT 100")
      .bind(member,at).all();
    if(!result.success)return reply(503,'source_unavailable');
    return reply(200,'ready',{customer_id:member,giveaways:result.results.map(row=>({...row,can_enter:
      row.entered_at===null&&row.opens_at<=at&&at<row.closes_at}))});
  }catch{return reply(503,'source_unavailable');}
}
