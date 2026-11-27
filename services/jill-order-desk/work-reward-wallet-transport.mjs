import {createHmac, timingSafeEqual} from 'node:crypto';

const SHOP='jill-work.myshopify.com';
const ENDPOINT=/^https:\/\/script\.google\.com\/macros\/s\/AKfycb[A-Za-z0-9_-]+\/exec$/;
const FIELDS=['member_id','operation_id','revision','delta','actor_staff_id','reverses','timestamp','nonce'];
const CODES=new Set(['applied','already_applied','insufficient_points','revision_conflict',
  'operation_conflict','invalid_reversal','member_unverified','history_capacity','unconfirmed']);
const digest=(secret,fields)=>createHmac('sha256',secret).update(fields.join('\n'),'utf8').digest('hex');

/** Sign and validate a server-to-server WORK wallet request. */
export async function applyWorkRewardWallet({
  approvedEndpoint,secret,receipt,now=Date.now,backendFetch=fetch,nonce=crypto.randomUUID(),
}){
  if(typeof approvedEndpoint!=='string'||!ENDPOINT.test(approvedEndpoint)||typeof secret!=='string'||secret.length<32)
    return {code:'wallet_not_enabled'};
  const fields={member_id:receipt.member_id,operation_id:receipt.operation_id,
    revision:String(receipt.revision),delta:String(receipt.delta),
    actor_staff_id:receipt.actor_staff_id,reverses:receipt.reverses??'',timestamp:String(now()),nonce};
  const values=FIELDS.map(key=>fields[key]);
  const signature=digest(secret,['jill_rewards_adjustment_apply_v1',SHOP,...values]);
  const body=new URLSearchParams({jill_rewards_adjustment_apply:'1',shop:SHOP,...fields,signature});
  try{
    const response=await backendFetch(approvedEndpoint,{method:'POST',redirect:'follow',
      headers:{'content-type':'application/x-www-form-urlencoded','accept':'application/json'},
      body,signal:AbortSignal.timeout(15000)});
    if(!response.ok||!response.body)return {code:'unconfirmed'};
    const reader=response.body.getReader();
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0,text='';
    try{
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>2048){await reader.cancel();return {code:'unconfirmed'};}
        text+=decoder.decode(value,{stream:true});
      }
    }finally{reader.releaseLock();}
    const value=JSON.parse(text+decoder.decode());
    if(!value||!CODES.has(value.code)||!/^[a-f0-9]{64}$/.test(value.signature))return {code:'unconfirmed'};
    const applied=value.code==='applied'||value.code==='already_applied';
    if(applied&&(!Number.isSafeInteger(value.balance_after)||value.balance_after<0||
       typeof value.applied_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.applied_at)))
      return {code:'unconfirmed'};
    const expected=digest(secret,['jill_rewards_adjustment_result_v1',SHOP,...values,value.code,
      applied?String(value.balance_after):'',applied?value.applied_at:'']);
    if(!timingSafeEqual(Buffer.from(value.signature,'hex'),Buffer.from(expected,'hex')))
      return {code:'unconfirmed'};
    return applied?{code:value.code,balance_after:value.balance_after,applied_at:value.applied_at}:{code:value.code};
  }catch{return {code:'unconfirmed'};}
}
