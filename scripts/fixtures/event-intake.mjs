// Synthetic local Sheets/lock fixture running the actual signed intake source.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,createHmac} from 'node:crypto';
import vm from 'node:vm';
import {exchangeWorkEventInquiry as exchange,WORK_EVENT_GUEST_CLAIM_TTL_MS} from '../../backend/work-event-intake.mjs';
export const EVENT_FIXTURE_NOW=1794744000000;
export function createEventIntakeFixture({nowMs=EVENT_FIXTURE_NOW}={}){
const SHOP='jill-work.myshopify.com',APP='f8e1ebdbae84490dc8ea5b133637e6c0',A='gid://shopify/Customer/111',B='gid://shopify/Customer/222';
const secret='synthetic-event-gateway-secret-not-real-at-least-32',appSecret='different-synthetic-shopify-secret-at-least-32';
let clock=nowMs,nonce=0,calls=0,enabled=true,locked=false,fault=null,tamper=x=>x,packets=[];
const uuid=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const source=readFileSync('backend/google-apps-script/JILL_Custom_Order_Automation_REWARDS.gs','utf8');
function fn(name){const a=source.indexOf('function '+name+'('),b=source.indexOf('\nfunction ',a+1);assert(a>=0&&b>a,name);return source.slice(a,b);}
class Sheet{
 constructor(name,headers){this.name=name;this.rows=[headers];}
 getLastRow(){return this.rows.length;}
 getRange(row,col,count=1,width=1){return {getValues:()=>Array.from({length:count},(_,i)=>Array.from({length:width},(_,j)=>this.rows[row+i-1]?.[col+j-1]??''))};}
 appendRow(row){if(fault?.sheet===this.name&&fault.phase==='before'){fault=null;throw Error('synthetic interrupted write');}this.rows.push([...row]);if(fault?.sheet===this.name&&fault.phase==='after'){fault=null;throw Error('synthetic lost append acknowledgment');}}
}
const context={JILL_REWARDS_RUNTIME:'WORK',JILL_CUSTOM_ORDER_SANDBOX:true,JILL:{SHEET_ID:'synthetic',SHEET_NAME:'Submissions'},
 Date:class extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='JILL_WORK_EVENT_INTAKE_ENABLED'?(enabled?'true':'false'):k==='JILL_CUSTOM_ORDER_GATEWAY_SECRET'?secret:''})},
 LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true;},releaseLock(){locked=false;}})},
 Utilities:{computeHmacSha256Signature:(s,k)=>[...createHmac('sha256',k).update(s).digest()],computeDigest:(_algo,s)=>[...createHash('sha256').update(s).digest()],DigestAlgorithm:{SHA_256:'SHA_256'}},
 CacheService:{getScriptCache:()=>({remove(){}})},JILL_WORK_HQ_CACHE_KEY:'synthetic',
};
vm.createContext(context);
const headers=source.slice(source.indexOf('const HEADERS = ['),source.indexOf('];',source.indexOf('const HEADERS = ['))+2);
const workflow=source.slice(source.indexOf('const JILL_CUSTOM_WORKFLOW ='),source.indexOf('\n});',source.indexOf('const JILL_CUSTOM_WORKFLOW ='))+4);
const owners=source.slice(source.indexOf("const JILL_CUSTOM_OWNER_SHEET="),source.indexOf('function jillCustomOrderGatewayCustomerList_'));
vm.runInContext(headers+'\n'+workflow+'\n'+owners,context);
const sheets={Submissions:new Sheet('Submissions',Array.from(vm.runInContext('HEADERS',context))),CustomOrderOwners:new Sheet('CustomOrderOwners',Array.from(vm.runInContext('JILL_CUSTOM_OWNER_HEADERS',context))),CustomOrderEvents:new Sheet('CustomOrderEvents',Array.from(vm.runInContext('JILL_CUSTOM_WORKFLOW.HEADERS',context)))};
context.SpreadsheetApp={openById:id=>{assert.equal(id,'synthetic');return {getSheetByName:name=>sheets[name]??null,insertSheet(){throw Error('NO_NEW_SHEETS');}};},flush(){}};
for(const name of ['jillCustomOrderEventsFor_','jillCustomOrderAppendEvent_','jillWorkHqReadOnlySheet_','constantTimeEqual_','saveSubmission_','serializeValue_'])vm.runInContext(fn(name),context);
const eventSource=readFileSync('backend/google-apps-script/JILL_WORK_EVENT_INTAKE_SOURCE.gs','utf8');
assert.doesNotMatch(eventSource,/function doPost|insertSheet|MailApp|CalendarApp|draftOrder|UrlFetchApp/);vm.runInContext(eventSource,context);
const transport=async packet=>{calls++;packets.push(packet);const result=context.jillWorkEventInquiry_(JSON.parse(JSON.stringify(packet)));return tamper(JSON.parse(JSON.stringify(result)));};
const token=(user=A,expired=false)=>{const t=Math.floor(clock/1000),h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),p=Buffer.from(JSON.stringify({aud:APP,dest:SHOP,sub:user,iat:t-60,nbf:t-60,exp:expired?t-1:t+240,jti:'synthetic-event-session'})).toString('base64url');return h+'.'+p+'.'+createHmac('sha256',appSecret).update(h+'.'+p).digest('base64url');};
function request(user=null,{expired=false,proxy=true}={}){
 const params=new URLSearchParams({shop:SHOP,timestamp:String(Math.floor(clock/1000)),path_prefix:'/apps/jill-custom-order'});
 const canonical=[...params].map(([k,v])=>k+'='+v).sort().join('');params.set('signature',createHmac('sha256',appSecret).update(canonical).digest('hex'));
 return new Request('https://synthetic.invalid/event'+(proxy?'?'+params:''),{method:'POST',headers:user?{Authorization:'Bearer '+token(user,expired)}:{}});
}
const inquiry=n=>({version:1,request_kind:'event_service',request_id:'jill:event:'+uuid(n),operation_id:uuid(n+100),requested:{start_at:'2027-02-20T16:00:00-05:00',end_at:'2027-02-20T18:00:00-05:00',time_zone:'America/New_York'},venue:{name:'Synthetic venue',address:'1 Fixture Way',city:'Jacksonville',access_notes:'Loading dock'},services:['balloons','installation'],contact:{name:'Synthetic guest',email:'same-contact@example.invalid',phone:'',organization:''},notes:'Synthetic only'});
const code=n=>Buffer.alloc(32,n).toString('base64url');
const base={enabled:true,appSecret,secret,transport,rateLimit:async()=>true,now:()=>clock,makeNonce:()=>String(++nonce).padStart(32,'0'),claimTtlMs:WORK_EVENT_GUEST_CLAIM_TTL_MS};
const submit=(n,more={})=>exchange({...base,action:'submit',request:request(),inquiry:inquiry(n),claimToken:code(n),...more});
const claim=(n,user=A,op=uuid(n+200),more={})=>exchange({...base,action:'claim',request:request(user,{proxy:false}),requestId:inquiry(n).request_id,operationId:op,claimToken:code(n),...more});
const read=(n,user=A,more={})=>exchange({...base,action:'read',request:request(user,{proxy:false}),requestId:inquiry(n).request_id,operationId:uuid(n+300),...more});
const count=()=>Object.fromEntries(Object.entries(sheets).map(([k,s])=>[k,s.rows.length-1]));
return {base,submit,claim,read,count,request,token,inquiry,code,uuid,transport,context,sheets,eventSource,SHOP,APP,A,B,secret,appSecret,
 get clock(){return clock;},set clock(v){clock=v;},get calls(){return calls;},
 get packets(){return packets;},set fault(v){fault=v;},set tamper(v){tamper=v;},set enabled(v){enabled=v;},set locked(v){locked=v;}};
}
