// Shared proof-of-possession primitives. No authentication or persistence.
import {createHash,timingSafeEqual} from 'node:crypto';
export const WORK_REQUEST_CLAIM_MAX_AGE_MS=90*24*60*60*1000;
export function workRequestClaimDigest(token,{requestId,domain='jill_work_contact_claim_v1'}={}){
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)||Buffer.from(token,'base64url').length!==32||Buffer.from(token,'base64url').toString('base64url')!==token)throw Error('claim_unverified');
 if(!['jill_work_contact_claim_v1','jill_work_event_claim_v1'].includes(domain)||
  (domain==='jill_work_event_claim_v1'&&!/^jill:event:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(requestId||'')))throw Error('claim_unverified');
 // The legacy Contact digest remains exactly byte-compatible.
 return createHash('sha256').update(domain+'\n'+(domain==='jill_work_event_claim_v1'?requestId+'\n':'')+token,'utf8').digest('hex');
}
export function sameWorkClaimDigest(a,b){
 if(![a,b].every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)))return false;
 return timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
}
