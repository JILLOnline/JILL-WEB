// SOURCE ONLY. No HTTP route/default transport/provider activation. The
// authenticated event command adapter targets the existing Google WORK owner.
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {verifyShopifyAppProxyRequest} from './shopify-work-app-proxy-auth.mjs';
import {verifyWorkCustomerAccountSession} from './customer-account-work-session.mjs';
import {readWorkMerchantPermission} from '../services/jill-order-desk/merchant-access.mjs';
import {workRequestClaimDigest,sameWorkClaimDigest} from './work-request-claim.mjs';
const SHOP='jill-work.myshopify.com',UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const ID=/^jill:event:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const WORK_EVENT_GUEST_CLAIM_TTL_MS=7*24*60*60*1000;
const SERVICES=Object.freeze(['planning','balloons','backdrops','table_styling','centerpieces','installation','teardown','personalized_product_extras']);
const deny=()=>{throw Error('event_request_unverified');};
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
const shape=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(x,max,empty=false)=>typeof x==='string'&&x.trim()===x&&x.length<=max&&(empty||x.length>0)&&!/[\x00-\x1f]/.test(x);
const sha=x=>createHash('sha256').update(x).digest('hex');
function localTime(value,zone){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(?:Z|[+-]\d{2}:\d{2})$/.test(value))deny();
 const date=new Date(value);if(!Number.isFinite(date.getTime()))deny();
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const p=Object.fromEntries(formatter.formatToParts(date).map(x=>[x.type,x.value]));
 if(value.slice(0,16)!==`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`)deny();
 return date.toISOString();
}
export function normalizeWorkEventInquiry(value){
 if(!shape(value,['version','request_kind','request_id','operation_id','requested','venue','services','contact','notes'])||value.version!==1||value.request_kind!=='event_service'||!ID.test(value.request_id)||!UUID.test(value.operation_id))deny();
 const {requested:r,venue:v,contact:c}=value;
 if(!shape(r,['start_at','end_at','time_zone'])||!text(r.time_zone,100)||!(r.time_zone==='UTC'||r.time_zone.includes('/'))||
  !shape(v,['name','address','city','access_notes'])||!text(v.name,200)||!text(v.address,500)||!text(v.city,120)||!text(v.access_notes,500,true)||
  !shape(c,['name','email','phone','organization'])||!text(c.name,120)||!text(c.email,254)||!/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(c.email)||!text(c.phone,40,true)||!text(c.organization,200,true)||
  !Array.isArray(value.services)||!value.services.length||value.services.length>SERVICES.length||new Set(value.services).size!==value.services.length||value.services.some(x=>!SERVICES.includes(x))||!text(value.notes,2000,true))deny();
 let zone,start,end;try{zone=new Intl.DateTimeFormat('en',{timeZone:r.time_zone}).resolvedOptions().timeZone;start=localTime(r.start_at,zone);end=localTime(r.end_at,zone);}catch{deny();}
 if(Date.parse(end)<=Date.parse(start)||(['jacksonville','ocala'].includes(v.city.toLowerCase())&&zone!=='America/New_York'))deny();
 // No lead-time, radius, booking availability, deposit or price is invented.
 return Object.freeze({version:1,request_kind:'event_service',request_id:value.request_id,operation_id:value.operation_id,
  requested:Object.freeze({start_at:r.start_at,end_at:r.end_at,time_zone:zone,start_utc:start,end_utc:end}),
  venue:Object.freeze({name:v.name,address:v.address,city:v.city,access_notes:v.access_notes}),services:Object.freeze([...value.services].sort()),contact:Object.freeze({name:c.name,email:c.email,phone:c.phone,organization:c.organization}),notes:value.notes});
}
const COMMAND_FIELDS=['action','mode','shop','request_id','operation_id','actor','customer_gid','payload_json','claim_sha256','claim_ttl_ms','timestamp','nonce'];
const RECEIPT_FIELDS=['version','operation','state','shop','request_id','operation_id','input_sha256','record_sha256','owner_customer_gid','source_revision','issued_at_ms','nonce','inquiry'];
const canonical=(domain,value,fields)=>domain+'\n'+JSON.stringify(fields.map(k=>value[k]));
const sign=(domain,value,fields,secret)=>createHmac('sha256',secret).update(canonical(domain,value,fields)).digest('hex');
const proofs=new WeakSet();
const held=state=>Object.freeze({state,can_confirm_booking:false,can_create_calendar_event:false,can_invoice:false,can_charge_customer:false});
async function context(options,action){
 const {request,appSecret,now=Date.now}=options;let customer='',actor='guest',verify=()=>{};
 if(action==='read'&&options.merchant===true){
  const {session}=await options.authenticate.admin(request);
  const access=await readWorkMerchantPermission({db:options.db,session,action:'requests.read'});
  if(!access.allowed||access.role!=='owner')deny();actor='merchant';
  verify=async()=>{const p=await readWorkMerchantPermission({db:options.db,session,action:'requests.read'});if(!p.allowed||p.staffId!==access.staffId)deny();};
 }else{
  if(action==='submit')verifyShopifyAppProxyRequest(request,{appSecret,expectedShop:SHOP,now});
  const auth=request?.headers?.get('authorization');
  if(auth!==null&&auth!==undefined){
   if(!auth.startsWith('Bearer '))deny();
   verify=()=>verifyWorkCustomerAccountSession(auth.slice(7),{appSecret,now});
   customer=verify().customerGid;actor='customer';
  }else if(action!=='submit')deny();
 }
 const identityVerify=verify;
 return {actor,customer,verify:async()=>{
  if(action==='submit')verifyShopifyAppProxyRequest(request,{appSecret,expectedShop:SHOP,now});
  await identityVerify();
 }};
}
export async function exchangeWorkEventInquiry(options={}){
 if(options.enabled!==true)return held('not_connected');
 const {action,now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),secret,transport,rateLimit}=options;
 if(!['submit','claim','read'].includes(action)||typeof secret!=='string'||secret.length<32||typeof transport!=='function'||typeof rateLimit!=='function')return held('source_unavailable');
 try{
  if(action==='submit'&&options.claimTtlMs!==undefined&&options.claimTtlMs!==WORK_EVENT_GUEST_CLAIM_TTL_MS)return held('claim_expiry_policy_mismatch');
  const ctx=await context(options,action);await ctx.verify();
  if(await rateLimit({shop:SHOP,customer:ctx.customer||null})!==true)return held('rate_limited');await ctx.verify();
  const event=action==='submit'?normalizeWorkEventInquiry(options.inquiry):null;
  const id=event?.request_id??options.requestId,op=event?.operation_id??options.operationId;
  if(!ID.test(id||'')||!UUID.test(op||''))deny();
  const digest=action==='read'?'':workRequestClaimDigest(options.claimToken,{requestId:id,domain:'jill_work_event_claim_v1'});
  const payload=event?JSON.stringify(event):'',inputHash=event?sha(payload):null;
  const send=async mode=>{
   await ctx.verify();const packet={action,mode,shop:SHOP,request_id:id,operation_id:op,actor:ctx.actor,customer_gid:ctx.customer,payload_json:payload,claim_sha256:digest,claim_ttl_ms:action==='submit'?WORK_EVENT_GUEST_CLAIM_TTL_MS:0,timestamp:now(),nonce:makeNonce()};
   if(!Number.isSafeInteger(packet.timestamp)||!/^[A-Za-z0-9_-]{32}$/.test(packet.nonce))deny();
   const signed=Object.freeze({...packet,signature:sign('jill_work_event_command_v1',packet,COMMAND_FIELDS,secret)});
   const response=await transport(signed);await ctx.verify();
   if(!shape(response,[...RECEIPT_FIELDS,'signature'])||response.version!==1||response.operation!=='event_service.receipt'||response.shop!==SHOP||response.request_id!==id||response.operation_id!==op||response.nonce!==packet.nonce||
    !Number.isSafeInteger(response.issued_at_ms)||response.issued_at_ms>now()||now()-response.issued_at_ms>120000||
    !sameWorkClaimDigest(response.signature,sign('jill_work_event_receipt_v1',response,RECEIPT_FIELDS,secret)))deny();
   if(!['received','claimed','present','missing','claim_unverified','conflicting','unavailable'].includes(response.state))deny();
   if(['received','claimed','present'].includes(response.state)){
    if(!/^[a-f0-9]{64}$/.test(response.input_sha256)||!(response.owner_customer_gid===null||/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(response.owner_customer_gid||''))||!/^[a-f0-9]{64}$/.test(response.record_sha256)||!Number.isSafeInteger(response.source_revision)||response.source_revision<1||response.source_revision>100||
     (inputHash&&response.input_sha256!==inputHash)||((action==='claim'||(action==='read'&&ctx.actor==='customer'))&&response.owner_customer_gid!==ctx.customer))deny();
    let inquiry=null;
    if(response.state==='present'){
     const event=response.inquiry;inquiry=normalizeWorkEventInquiry({...event,requested:{start_at:event?.requested?.start_at,end_at:event?.requested?.end_at,time_zone:event?.requested?.time_zone}});
     if(inquiry.request_id!==id||sha(JSON.stringify(inquiry))!==response.input_sha256)deny();
    }else if(response.inquiry!==null)deny();
    const proof=Object.freeze({...held(response.state),request_kind:'event_service',request_id:id,operation_id:op,
     record_sha256:response.record_sha256,verified_at_ms:response.issued_at_ms,inquiry,owner_customer_gid:response.owner_customer_gid,source_revision:response.source_revision});proofs.add(proof);return proof;
   }
   return held(response.state);
  };
  if(action==='read')return await send('receipt');
  const existing=await send('receipt');if(existing.state!=='missing')return existing;
  const ack=await send('execute');if(!['received','claimed'].includes(ack.state))return ack;
  // An ACK is not a committed intake/claim until fresh authenticated readback.
  return await send('receipt');
 }catch{return held('unavailable');}
}
export function workEventQuoteSource(proof,{nowMs=Date.now()}={}){
 if(!proofs.has(proof)||proof.state!=='present'||!Number.isSafeInteger(nowMs)||nowMs<proof.verified_at_ms||nowMs-proof.verified_at_ms>120000||!/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(proof.owner_customer_gid||''))deny();
 return Object.freeze({submissionId:proof.request_id,event_context:Object.freeze({requested:proof.inquiry.requested,venue:proof.inquiry.venue,services:proof.inquiry.services}),source:Object.freeze({customer_gid:proof.owner_customer_gid,revision:proof.source_revision,sha256:proof.record_sha256})});
}
