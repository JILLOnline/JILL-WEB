// Approved source policy. No payment/booking/notification transport dispatch.
import {agreementHash,readAcceptedWorkQuoteForDraft,readWorkEventAgreementEvidence,isVerifiedWorkEventAgreementEvidence} from './work-quote-agreement.mjs';
import {verifiedWorkOrderPayment} from './work-order-read.mjs';
import {workEventQuoteSource} from '../../backend/work-event-intake.mjs';
import {readWorkMerchantPermission} from './merchant-access.mjs';
const fail=()=>{throw Error('event_payment_unverified');};
const out=(state,reason,extra={})=>Object.freeze({state,...(reason?{reason}:{}),...extra,can_charge_customer:false,can_confirm_booking:false,can_create_calendar_event:false});
function parts(ms,zone){return Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));}
function localDeadline(date,days,zone){
 const day=new Date(Date.UTC(Number(date.year),Number(date.month)-1,Number(date.day)-days));
 const target=Date.UTC(day.getUTCFullYear(),day.getUTCMonth(),day.getUTCDate(),17);let candidate=target;
 for(let i=0;i<4;i++){const p=parts(candidate,zone),wall=Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day),Number(p.hour),Number(p.minute),Number(p.second)),next=candidate+(target-wall);if(next===candidate)break;candidate=next;}
 const p=parts(candidate,zone);if(Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day),Number(p.hour),Number(p.minute),Number(p.second))!==target)fail();return candidate;
}
export function prepareWorkEventPaymentTerms({accepted,command}={}){
 const t=accepted?.terms,c=command,total=t?.totals?.total_cents;
 if(!t||c?.shop!==t.shop||c.request_id!==t.submission_id||c.agreement_revision!==t.revision||c.agreement_hash!==accepted.hash||c.customer_gid!==t.customer_gid||c.acceptance_operation_id!==accepted.operationId||c.source_revision!==t.source_revision||c.source_sha256!==t.source_sha256||t.currency!=='USD'||!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(c.start_ms)||!Number.isSafeInteger(c.setup_ms)||c.setup_ms<0)fail();
 const first=c.start_ms-c.setup_ms,local=parts(first,c.time_zone),due=localDeadline(local,7,c.time_zone),reminder=localDeadline(parts(due,c.time_zone),2,c.time_zone),deposit=Math.floor(total/2)+total%2;
 const terms={version:1,policy:'event_50pct_7calendar_days_1700_v1',shop:t.shop,request_id:t.submission_id,customer_gid:t.customer_gid,agreement_revision:t.revision,agreement_hash:accepted.hash,acceptance_operation_id:accepted.operationId,source_revision:t.source_revision,source_sha256:t.source_sha256,currency:t.currency,total_cents:total,deposit_cents:deposit,balance_cents:total-deposit,first_setup_ms:first,time_zone:c.time_zone,venue_sha256:c.venue_sha256,balance_due_at_ms:due,reminder_at_ms:reminder};
 return Object.freeze({terms:Object.freeze(terms),hash:agreementHash(terms),document_sha256:agreementHash({agreement_sha256:accepted.hash,event_payment_terms:terms})});
}
const evidenceBinding=p=>({shop:p.terms.shop,request_id:p.terms.request_id,customer_gid:p.terms.customer_gid,agreement_revision:p.terms.agreement_revision,agreement_hash:p.terms.agreement_hash,document_sha256:p.document_sha256,payment_terms_sha256:p.hash});
function paymentMatches(payment,accepted,p,clock){
 const t=p.terms;
 return payment&&payment.shop===t.shop&&payment.submission_id===t.request_id&&payment.customer_gid===t.customer_gid&&payment.quote_revision===t.agreement_revision&&payment.quote_hash===t.agreement_hash&&payment.operation_id===t.acceptance_operation_id&&accepted.draftGid===payment.draft_gid&&(!accepted.orderGid||accepted.orderGid===payment.id)&&payment.currency===t.currency&&payment.original_total_cents===t.total_cents&&payment.current_total_cents===t.total_cents&&payment.cancelled_at===null&&['PAID','PARTIALLY_PAID'].includes(payment.financial_status)&&payment.observed_at_ms<=clock&&clock-payment.observed_at_ms<=60000&&payment.net_paid_cents+payment.outstanding_cents===t.total_cents;
}
export function createWorkEventPaymentGate({session,eventProof,readPayment,readSignature,now=Date.now}={}){
 return async({tx,command})=>{
  try{
   const permission=await readWorkMerchantPermission({db:tx.db,session,action:'booking.resources.manage'});
   if(!permission.allowed||permission.staffId!==command.staff_id)return out('blocked','hq_authorization_required');
   const mapped=workEventQuoteSource(eventProof,{nowMs:now()});
   const accepted=await readAcceptedWorkQuoteForDraft({db:tx.db,submissionId:command.request_id,revision:command.agreement_revision,operationId:command.acceptance_operation_id,readAuthorizedSource:async()=>mapped.source,nowMs:now()});
   const p=prepareWorkEventPaymentTerms({accepted,command}),signature=await readSignature?.({accepted,paymentTerms:p,binding:evidenceBinding(p),tx});
   if(!isVerifiedWorkEventAgreementEvidence(signature)||signature.kind!=='event_signature'||agreementHash(signature.binding)!==agreementHash(evidenceBinding(p))||signature.valid_until_ms<=now())return out('blocked','agreement_signature_required');
   const payment=verifiedWorkOrderPayment(await readPayment?.({accepted,tx})),clock=now();
   if(!paymentMatches(payment,accepted,p,clock))return out('blocked','payment_readback_required');
   const required=clock<p.terms.balance_due_at_ms?p.terms.deposit_cents:p.terms.total_cents;
   if(payment.net_paid_cents<required)return out('blocked',required===p.terms.total_cents?'full_payment_required':'deposit_required',{required_cents:required});
   const until=Math.min(signature.valid_until_ms,payment.observed_at_ms+60000,...(clock<p.terms.balance_due_at_ms?[p.terms.balance_due_at_ms]:[]));
   tx.restrictDeadline?.(until);
   return Object.freeze({state:'verified',request_id:command.request_id,agreement_revision:command.agreement_revision,agreement_hash:command.agreement_hash,staff_id:command.staff_id,receipt_sha256:agreementHash({policy_terms:p.hash,signature_receipt:signature.evidence.receipt_id,order_gid:payment.id,order_updated_at_ms:payment.updated_at_ms,net_paid_cents:payment.net_paid_cents,operation_id:command.operation_id}),payment_verified:true,terms:p.terms,valid_until_ms:until});
  }catch{return out('blocked','agreement_or_payment_unavailable');}
 };
}
// Source-only one-time consent/readback model. No card/vault/token collection,
// SDK mutation, charge retry, link creation or reminder dispatch exists here.
export async function readWorkEventAutopay({accepted,command,readPayment,readConsent,now=Date.now}={}){
 try{
  const p=prepareWorkEventPaymentTerms({accepted,command}),payment=verifiedWorkOrderPayment(await readPayment({accepted})),clock=now();
  if(!paymentMatches(payment,accepted,p,clock))return out('unavailable','payment_readback_required');
  if(payment.outstanding_cents===0)return out('skip','already_paid');
  if(clock>=p.terms.first_setup_ms)return out('hq_follow_up','full_payment_required_before_setup',{fallback:'secure_payment_link_when_commissioned'});
  const binding={...evidenceBinding(p),amount_cents:p.terms.balance_cents,currency:p.terms.currency,charge_at_ms:p.terms.balance_due_at_ms};
  const consent=await readConsent?.({binding,paymentTerms:p});
  if(!isVerifiedWorkEventAgreementEvidence(consent)||consent.kind!=='event_autopay_consent'||agreementHash(consent.binding)!==agreementHash(binding)||consent.valid_until_ms<=now()||payment.outstanding_cents!==p.terms.balance_cents)return out('needs_consent','exact_balance_consent_required',{fallback:'secure_payment_link_when_commissioned'});
  const state=consent.evidence.charge_state;
  if(state==='failed')return out('hq_follow_up','autopay_failed',{fallback:'secure_payment_link_when_commissioned'});
  if(state==='pending'||state==='succeeded')return out('needs_reconciliation','autopay_already_attempted');
  return out(clock<p.terms.balance_due_at_ms?'scheduled':'dispatch_off',null,{amount_cents:p.terms.balance_cents,charge_at_ms:p.terms.balance_due_at_ms,reminder_at_ms:p.terms.reminder_at_ms,one_time:true,fallback:'secure_payment_link_when_commissioned'});
 }catch{return out('unavailable','consent_or_payment_unavailable');}
}
export {readWorkEventAgreementEvidence};

export async function readWorkEventSetupPayment({accepted,command,readPayment,now=Date.now}={}){
 try{const p=prepareWorkEventPaymentTerms({accepted,command}),payment=verifiedWorkOrderPayment(await readPayment({accepted}));
  if(!paymentMatches(payment,accepted,p,now()))return out('unavailable','payment_readback_required',{setup_payment_satisfied:false});
  return payment.outstanding_cents===0?out('verified',null,{setup_payment_satisfied:true}):out('hq_follow_up','full_payment_required_before_setup',{setup_payment_satisfied:false,fallback:'secure_payment_link_when_commissioned'});
 }catch{return out('unavailable','payment_readback_required',{setup_payment_satisfied:false});}
}
