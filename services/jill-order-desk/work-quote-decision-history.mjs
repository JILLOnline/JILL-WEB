// Source-only private protocol for the existing canonical request-event owner.
// Deliberately no fetch, endpoint or registered ingress. A separately gated
// composition provides transport; local tests execute the actual GS handler.
import {createHmac,timingSafeEqual,randomBytes} from 'node:crypto';
const SHOP='jill-work.myshopify.com';
const FIELDS=['shop','submission_id','operation_id','customer_gid','quote_revision',
  'quote_hash','source_revision','source_sha256','decision','expected_revision'];
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const HASH=/^[a-f0-9]{64}$/;
const fail=()=>{throw Error('unverified_quote_decision_history');};
const mac=(secret,parts)=>createHmac('sha256',secret).update(JSON.stringify(parts)).digest('hex');
export function signWorkQuoteDecisionHistoryRequest({command,mode,timestamp,nonce,secret}){
  if(command?.shop!==SHOP||Object.keys(command).length!==FIELDS.length||
    !FIELDS.every(k=>Object.hasOwn(command,k))||
    !/^[A-Za-z0-9._:-]{8,128}$/.test(command.submission_id)||!UUID.test(command.operation_id)||
    !/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(command.customer_gid)||
    !HASH.test(command.quote_hash)||!HASH.test(command.source_sha256)||
    !['accept','request_changes','decline'].includes(command.decision)||
    !['quote_revision','source_revision','expected_revision'].every(k=>
      Number.isSafeInteger(command[k])&&command[k]>=1&&command[k]<=100)||
    command.source_revision>command.expected_revision||
    !['project','ack','receipt'].includes(mode)||!Number.isSafeInteger(timestamp)||
    timestamp<1600000000000||!/^[A-Za-z0-9_-]{32}$/.test(nonce||'')||
    typeof secret!=='string'||secret.length<32)fail();
  return mac(secret,['quote_decision_history_request_v1',...FIELDS.map(k=>command[k]),mode,timestamp,nonce]);
}
export async function exchangeWorkQuoteDecisionHistory({command,mode,secret,transport,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url')}={}){
  if(typeof transport!=='function')fail();
  command=structuredClone(command);
  const timestamp=now(),nonce=makeNonce();
  const signature=signWorkQuoteDecisionHistoryRequest({command,mode,timestamp,nonce,secret});
  const response=await transport(Object.freeze({...command,mode,timestamp,nonce,signature}));
  const ended=now();
  const keys=[...FIELDS,'mode','nonce','verified_at_ms','state','event_revision','signature'];
  if(!response||typeof response!=='object'||Array.isArray(response)||
    JSON.stringify(response).length>2048||Object.keys(response).length!==keys.length||
    !keys.every(k=>Object.hasOwn(response,k))||
    !FIELDS.every(k=>response[k]===command[k])||response.mode!==mode||response.nonce!==nonce||
    !Number.isSafeInteger(ended)||ended<timestamp||ended-timestamp>60000||
    !Number.isSafeInteger(response.verified_at_ms)||response.verified_at_ms<timestamp||
    response.verified_at_ms>ended||
    !['present','missing','stale','conflicting','unavailable'].includes(response.state)||
    !Number.isSafeInteger(response.event_revision)||response.event_revision<0||
    response.event_revision>100||
    (response.state==='present'?(response.event_revision<command.source_revision+1||
      response.event_revision>command.expected_revision+1):response.event_revision!==0)||
    !HASH.test(response.signature||''))fail();
  const expected=mac(secret,['quote_decision_history_response_v1',...FIELDS.map(k=>command[k]),
    mode,nonce,response.verified_at_ms,response.state,response.event_revision]);
  if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(response.signature,'hex')))fail();
  return Object.freeze({state:response.state,event_revision:response.event_revision});
}

// Read-only extension of the same signed WORK authority transport. No provider
// handler or signing/charging endpoint is commissioned by this source protocol.
export async function exchangeWorkQuoteAuthorityEvidence({kind,binding,secret,transport,now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url')}={}){
 if(!['event_signature','event_autopay_consent'].includes(kind)||typeof transport!=='function'||typeof secret!=='string'||secret.length<32||binding?.shop!==SHOP||!HASH.test(binding.agreement_hash||''))fail();
 binding=structuredClone(binding);const timestamp=now(),nonce=makeNonce();
 const request={version:1,mode:'read',kind,binding,timestamp,nonce};
 request.signature=mac(secret,['quote_authority_evidence_request_v1',kind,binding,timestamp,nonce]);
 const r=await transport(Object.freeze(request)),ended=now();
 const fields=['version','kind','nonce','state','verified_at_ms','evidence','signature'];
 if(!r||JSON.stringify(r).length>4096||Object.keys(r).length!==fields.length||!fields.every(k=>Object.hasOwn(r,k))||r.version!==1||r.kind!==kind||r.nonce!==nonce||!['present','missing','superseded','revoked','unavailable'].includes(r.state)||!Number.isSafeInteger(r.verified_at_ms)||r.verified_at_ms<timestamp||r.verified_at_ms>ended||ended-timestamp>60000||!HASH.test(r.signature||''))fail();
 const expected=mac(secret,['quote_authority_evidence_response_v1',kind,binding,nonce,r.state,r.verified_at_ms,r.evidence]);
 if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(r.signature,'hex')))fail();
 return Object.freeze({state:r.state,evidence:structuredClone(r.evidence),verified_at_ms:r.verified_at_ms});
}

// Producer-side helpers for the SAME read-only authority protocol.
export function verifyWorkQuoteAuthorityEvidenceRequest({request:r,secret,now=Date.now}={}){
 const fields=['version','mode','kind','binding','timestamp','nonce','signature'];
 if(!r||Object.keys(r).length!==fields.length||!fields.every(k=>Object.hasOwn(r,k))||r.version!==1||r.mode!=='read'||!['event_signature','event_autopay_consent'].includes(r.kind)||r.binding?.shop!==SHOP||typeof secret!=='string'||secret.length<32||!Number.isSafeInteger(r.timestamp)||r.timestamp>now()||now()-r.timestamp>60000||!/^[A-Za-z0-9_-]{32}$/.test(r.nonce||'')||!HASH.test(r.signature||'')||JSON.stringify(r).length>4096)fail();
 const expected=mac(secret,['quote_authority_evidence_request_v1',r.kind,r.binding,r.timestamp,r.nonce]);
 if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(r.signature,'hex')))fail();
 return structuredClone(r);
}
export function signWorkQuoteAuthorityEvidenceResponse({request,state,evidence=null,secret,now=Date.now}={}){
 const r={version:1,kind:request.kind,nonce:request.nonce,state,verified_at_ms:now(),evidence};
 return {...r,signature:mac(secret,['quote_authority_evidence_response_v1',request.kind,request.binding,request.nonce,state,r.verified_at_ms,evidence])};
}
