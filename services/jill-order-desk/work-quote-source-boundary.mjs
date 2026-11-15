import {exchangeWorkEventInquiry,workEventQuoteSource} from '../../backend/work-event-intake.mjs';
import {readAuthorizedWorkOrder,workOrderReconciliationReaders} from './work-order-read.mjs';
// Private server composition only. No route, installed consumer or activation.
// Configuration and frozen snapshots come from server-owned modules, never a
// browser request body. The signed Google owner ledger remains source authority.
import {randomBytes} from 'node:crypto';
import {composeWorkDraftCreateCommand} from './work-draft-order-create-command.mjs';
import {readAuthorizedWorkDraftOrder} from './work-draft-order-read.mjs';
import {calculateAuthorizedWorkQuote} from './work-quote-calculation.mjs';
import {prepareAcceptedWorkDraftIntent,prepareAcceptedWorkDraftCalculation} from './work-quote-commerce-handoff.mjs';
import {readWorkGoogleQaOwnerBinding} from './work-google-owner-binding.mjs';
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {readWorkEventAgreementDocument,recordWorkEventAgreementAction,publishWorkQuote,readOwnedWorkQuote,recordWorkQuoteDecision,reconcileWorkOrder,reconcileWorkQuoteDecisionHistory,readAcceptedWorkQuoteForDraft,prepareWorkInvoice,reconcileWorkInvoice} from './work-quote-agreement.mjs';
import {verifyWorkCustomerAccountSession} from '../../backend/customer-account-work-session.mjs';
import {projectOwnedWorkQuotePreview,projectOwnedWorkOrderPreview} from '../../shared/work-owned-quote-preview.mjs';
const deny=()=>{throw Error('work_quote_source_access_denied');};
const off=()=>Object.freeze({state:'not_enabled',can_publish:false,can_accept:false,
  can_invoice:false,can_create_order:false});

// This is the only proof-to-agreement mapping. No client hash or draft item
// fingerprint participates. The existing reader verifies signature, one-time
// challenge, shop, request, revision and receipt age before returning a proof.
async function canonicalSource({binding,submissionId,sourceRevision,now,makeNonce}){
  if(binding?.requestKind==='event_service'){
    const proof=await exchangeWorkEventInquiry({...binding.eventAdapter,action:'read',requestId:submissionId,
      merchant:true,now,makeNonce});
    const mapped=workEventQuoteSource(proof,{nowMs:now()});
    if(mapped.submissionId!==submissionId||mapped.source.revision!==sourceRevision)deny();
    return mapped.source;
  }
  const proof=await readWorkGoogleQaOwnerBinding({
    ...binding,enabled:true,submissionId,sourceRevision,now,nonce:makeNonce(),
  });
  return Object.freeze({customer_gid:proof.owner_customer_gid,
    revision:proof.source_revision,sha256:proof.raw_payload_sha256});
}

export async function publishAuthorizedWorkQuote({
  enabled=false,request,authenticate,db,frozen,operationId,expectedRevision,
  sourceRevision=frozen?.terms?.source_revision,binding,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  if(enabled!==true)return off();
  // Preserve the exact reviewed revision/hash across every asynchronous step.
  const snapshot=structuredClone(frozen);
  const {session}=await authenticate.admin(request);
  const authorize=()=>readWorkMerchantPermission({db,session,action:'requests.write'});
  const permission=await authorize();
  if(!permission.allowed||permission.role!=='owner'||
    permission.staffId!==snapshot?.staffId)deny();
  return publishWorkQuote({db,frozen:snapshot,operationId,expectedRevision,now,
    readAuthorizedSource:async({submissionId,staffId})=>{
      if(staffId!==permission.staffId)deny();
      const source=await canonicalSource({binding,submissionId,sourceRevision,now,makeNonce});
      // Proof lookup can outlive a session or a revoked grant. Recheck the
      // existing boundary immediately before the repository may write.
      const current=await authorize();
      if(!current.allowed||current.role!=='owner'||current.staffId!==staffId)deny();
      return source;
    },
  });
}

// A per-call closure, not another session/cache. Token proof and canonical
// ownership are checked again after every outstanding private source request.
function customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce}){
  const authorization=request?.headers?.get('authorization');
  if(typeof authorization!=='string'||!authorization.startsWith('Bearer '))deny();
  const token=authorization.slice(7);
  const verify=()=>verifyWorkCustomerAccountSession(token,{appSecret,now});
  const identity=verify();
  const validUntilMs=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8')).exp*1000;
  return {identity,verify,validUntilMs,readOwnedSource:async({submissionId:requested,customerGid})=>{
    if(requested!==submissionId||customerGid!==identity.customerGid)deny();
    const source=await canonicalSource({binding,submissionId,sourceRevision,now,makeNonce});
    verify();
    if(source.customer_gid!==customerGid)deny();
    return source;
  }};
}
export async function readAuthenticatedWorkQuote({
  enabled=false,request,appSecret,db,submissionId,sourceRevision,binding,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),includeNativeOrder=false,merchant,
}={}){
  if(enabled!==true)return off();
  const context=customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce});
  const result=await readOwnedWorkQuote({db,submissionId,...context,nowMs:now(),now});
  context.verify();
  const preview=projectOwnedWorkQuotePreview(result);
  if(includeNativeOrder!==true)return preview;
  return {...preview,native_order:await readAuthenticatedWorkOrder({enabled,request,appSecret,db,submissionId,sourceRevision,binding,now,makeNonce,merchant})};
}
export async function recordAuthenticatedWorkQuoteDecision({
  enabled=false,request,appSecret,db,submissionId,sourceRevision,binding,
  decision,operationId,revision,hash,currency,totalCents,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  if(enabled!==true)return off();
  if(currency!=='USD'||!Number.isSafeInteger(totalCents)||totalCents<0||totalCents>100000000)deny();
  const context=customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce});
  const checkedNow=()=>{context.verify();return now();};
  const receipt=await recordWorkQuoteDecision({db,submissionId,...context,decision,operationId,revision,hash,
    expectedTerms:{currency,total_cents:totalCents},nowMs:checkedNow(),now:checkedNow});
  context.verify();
  return receipt;
}

// HQ source composition, still OFF/no route. Projection requires a separate
// explicit project=true; ordinary read-model reconciliation performs no append.
export async function reconcileAuthorizedWorkQuoteDecisionHistory({
  enabled=false,request,authenticate,db,submissionId,quoteRevision,operationId,
  sourceRevision,binding,transport,secret,project=false,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  if(enabled!==true)return off();
  const {session}=await authenticate.admin(request);
  const authorize=async()=>{
    const access=await readWorkMerchantPermission({db,session,action:project===true?'requests.write':'requests.read'});
    if(!access.allowed||access.role!=='owner')deny();
  };
  await authorize();
  const result=await reconcileWorkQuoteDecisionHistory({enabled:true,db,submissionId,quoteRevision,
    operationId,transport,secret,project,now,makeNonce,
    readAuthorizedSource:async()=>{
      const source=await canonicalSource({binding,submissionId,sourceRevision,now,makeNonce});
      await authorize();return source;
    },
  });
  await authorize();
  return result;
}

// Acceptance → immutable native input, SOURCE ONLY. No create transport is
// provided and no commerce executor is called. Real API adapters stay gated.
export async function inspectAuthorizedAcceptedWorkDraftIntent({
  enabled=false,request,authenticate,db,submissionId,quoteRevision,operationId,
  sourceRevision,binding,transport,secret,now=Date.now,
  makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  const held=state=>Object.freeze({state,intent:null,valid_until_ms:null,
    can_create_order:false,can_invoice:false,can_charge_customer:false,can_book_event:false});
  if(enabled!==true)return held('not_enabled');
  // The existing verifier performs both signed ACK and authenticated readback.
  const history=await reconcileAuthorizedWorkQuoteDecisionHistory({enabled:true,request,authenticate,
    db,submissionId,quoteRevision,operationId,sourceRevision,binding,transport,secret,project:false,now,makeNonce});
  if(history.state!=='confirmed')return held(history.state==='pending'?'pending':
    ['stale','conflicting','no_decision'].includes(history.state)?'conflicting':'unavailable');
  if(history.decision!=='accept'||history.operation_id!==operationId)return held('conflicting');
  const {session}=await authenticate.admin(request);
  const authorize=async()=>{
    const access=await readWorkMerchantPermission({db,session,action:'quote.calculate'});
    if(!access.allowed||access.role!=='owner')deny();
    return access;
  };
  const readAccepted=()=>readAcceptedWorkQuoteForDraft({db,submissionId,revision:quoteRevision,operationId,nowMs:now(),
    readAuthorizedSource:async()=>{
      const source=await canonicalSource({binding,submissionId,sourceRevision,now,makeNonce});
      await authorize();return source;
    }});
  let accepted;
  try{await authorize();accepted=await readAccepted();}
  catch(error){return held(['work_agreement_acceptance_unverified','work_agreement_stale_or_expired_quote',
    'work_agreement_draft_conflict'].includes(error?.message)?'conflicting':'unavailable');}
  let calculation;
  if(['accepted_pending_event','event_confirmed'].includes(accepted.commerceState)){
    const result=await calculateAuthorizedWorkQuote({enabled:true,request,authenticate,db,now,
      readIntent:async({staffId})=>{
        if(staffId!==accepted.staffId)deny();
        return prepareAcceptedWorkDraftCalculation({accepted}).intent;
      }});
    if(result.state!=='calculated')return held('unavailable');
    calculation=result.calculation;
  }
  // An authoritative row/owner/permission change during native preflight must
  // not bind a delayed result. The original operation and snapshot stay fixed.
  try{
    const current=await readAccepted();const access=await authorize();
    if(current.hash!==accepted.hash||current.operationId!==accepted.operationId||access.staffId!==current.staffId)
      return held('conflicting');
    accepted=current;
  }catch{return held('unavailable');}
  const prepared=prepareAcceptedWorkDraftIntent({accepted,calculation,nowMs:now()});
  if(!prepared.intent)return prepared;
  return Object.freeze({...prepared,acceptance:Object.freeze({confirmed:true,
    submission_id:submissionId,operation_id:operationId,quote_revision:quoteRevision,
    quote_hash:accepted.hash,customer_gid:accepted.terms.customer_gid,
    source_revision:accepted.terms.source_revision,source_sha256:accepted.terms.source_sha256,
    event_revision:history.event_revision})});
}

// Readback only: derive the expected Draft Order ID from the existing owned
// D1 intent/link. Browser order IDs and URLs are not accepted as selectors.
export async function readAuthorizedAcceptedWorkDraftOrder({enabled=false,request,authenticate,db,
  submissionId,quoteRevision,operationId,sourceRevision,binding,now=Date.now,
  makeNonce=()=>randomBytes(24).toString('base64url'),deadlineMs=10000,includeInvoice=false,
}={}){
  return readAuthorizedWorkDraftOrder({enabled,request,authenticate,db,now,deadlineMs,includeInvoice,
    readExpected:()=>readAcceptedWorkQuoteForDraft({db,submissionId,revision:quoteRevision,operationId,nowMs:now(),
      readAuthorizedSource:()=>canonicalSource({binding,submissionId,sourceRevision,now,makeNonce})}),
  });
}

// Preparation only. Reuse the verified acceptance/native preflight boundary;
// never enable draft.create, call a mutation or consume a create claim here.
export async function composeAuthorizedWorkDraftCreateCommand({enabled=false,request,authenticate,db,
  submissionId,quoteRevision,operationId,sourceRevision,binding,transport,secret,now=Date.now,
  makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  const held=state=>Object.freeze({state,command:null,dispatch_enabled:false,
    can_create_order:false,can_invoice:false,can_charge_customer:false,can_book_event:false});
  if(enabled!==true)return held('not_enabled');
  const bound=await inspectAuthorizedAcceptedWorkDraftIntent({enabled:true,request,authenticate,db,
    submissionId,quoteRevision,operationId,sourceRevision,binding,transport,secret,now,makeNonce});
  if(bound.state!=='not_attempted')return held(bound.state);
  try{
    const {session}=await authenticate.admin(request);
    const accepted=await readAcceptedWorkQuoteForDraft({db,submissionId,revision:quoteRevision,operationId,nowMs:now(),
      readAuthorizedSource:()=>canonicalSource({binding,submissionId,sourceRevision,now,makeNonce})});
    const permission=await readWorkMerchantPermission({db,session,action:'quote.calculate'});
    if(!permission.allowed||permission.role!=='owner'||permission.staffId!==accepted.staffId)return held('unavailable');
    const composed=composeWorkDraftCreateCommand({accepted,bound,nowMs:now()});
    return composed.state==='composed'?Object.freeze({...composed,binding:bound}):composed;
  }catch{return held('unavailable');}
}

// Server-only loader shared by post-claim verification and authenticated reads.
// The source bridge performs a fresh challenged canonical owner/revision read.
export function readWorkAcceptedDraftSource({db,submissionId,quoteRevision,operationId,sourceRevision,binding,
 now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url')}={}){
 return readAcceptedWorkQuoteForDraft({db,submissionId,revision:quoteRevision,operationId,nowMs:now(),
  readAuthorizedSource:()=>canonicalSource({binding,submissionId,sourceRevision,now,makeNonce})});
}

// Native order facts only. The server-owned linked Draft Order selects Order.
export function readAuthorizedAcceptedWorkOrder(options={}){
 return readAuthorizedWorkOrder({...options,readExpected:()=>readWorkAcceptedDraftSource(options)});
}

// Read-only Shopify consumer: only the existing D1 resource link is recorded.
// No route, creation, invoice, payment, booking or fulfillment command.
export async function reconcileAuthorizedAcceptedWorkOrder(options={}){
 const held=state=>Object.freeze({state,can_create_order:false,can_invoice:false,can_charge_customer:false,can_book_event:false});
 if(options.enabled!==true)return held('not_enabled');
 // Authenticate before the consumer may read private D1 rows. The readback
 // repeats Owner/scope/source verification around its SDK query.
 try{
  const {session}=await options.authenticate.admin(options.request);
  const access=await readWorkMerchantPermission({db:options.db,session,action:'order.read'});
  if(!access.allowed||access.role!=='owner')return held(access.code==='authority_unavailable'?'unavailable':'permission_denied');
  const readers=workOrderReconciliationReaders({readback:()=>readAuthorizedAcceptedWorkOrder(options)});
  return Object.freeze({...await reconcileWorkOrder({db:options.db,submissionId:options.submissionId,
    nowMs:(options.now??Date.now)(),...readers}),can_create_order:false,can_invoice:false,can_charge_customer:false,can_book_event:false});
 }catch{return held('unavailable');}
}

// Invoice preparation/recovery only. No SDK mutation, message or customer URL.
export async function inspectAuthorizedWorkInvoice(options={}){
 if(options.enabled!==true)return {state:'not_enabled',dispatch_enabled:false};
 try{
  const {session}=await options.authenticate.admin(options.request);
  const access=await readWorkMerchantPermission({db:options.db,session,action:'invoice.read'});
  if(!access.allowed||access.role!=='owner')return {state:'unavailable',dispatch_enabled:false};
  const accepted=await readWorkAcceptedDraftSource(options);
  const read=await readAuthorizedAcceptedWorkDraftOrder({...options,includeInvoice:true});
  if(read.state!=='verified_match')return {state:'unavailable',dispatch_enabled:false};
  const prepared=prepareWorkInvoice({accepted,draft:read.draft,staffId:access.staffId,nowMs:(options.now??Date.now)()});
  return {state:'eligible',prepared,dispatch_enabled:false};
 }catch{return {state:'ineligible',dispatch_enabled:false};}
}
export async function reconcileAuthorizedWorkInvoice(options={}){
 if(options.enabled!==true)return {state:'not_enabled',dispatch_enabled:false};
 try{
  const {session}=await options.authenticate.admin(options.request);
  const access=await readWorkMerchantPermission({db:options.db,session,action:'invoice.read'});
  if(!access.allowed||access.role!=='owner')return {state:'unavailable',dispatch_enabled:false};
  return {...await reconcileWorkInvoice({db:options.db,submissionId:options.submissionId,operationId:options.invoiceOperationId,
   ack:options.ack,readInvoice:async()=>{
    const read=await readAuthorizedAcceptedWorkDraftOrder({...options,includeInvoice:true});
    if(read.state!=='verified_match')return {state:read.state==='mismatch'?'conflicting':'unavailable'};
    const accepted=await readWorkAcceptedDraftSource(options);
    return {state:'verified_match',accepted,draft:read.draft};
   }}),dispatch_enabled:false};
 }catch{return {state:'unavailable',dispatch_enabled:false};}
}
export async function dispatchAuthorizedWorkInvoice(options={}){
 if(options.enabled!==true)return {state:'not_enabled',dispatch_enabled:false};
 try{
  const {session}=await options.authenticate.admin(options.request);
  const access=await readWorkMerchantPermission({db:options.db,session,action:'invoice.send'});
  return {state:access.allowed?'execution_unavailable':access.code==='feature_not_enabled'?'policy_off':'permission_denied',dispatch_enabled:false};
 }catch{return {state:'permission_denied',dispatch_enabled:false};}
}

// Signed My JILL query composition. The merchant context is server-owned,
// never customer auth promoted into Admin auth; no new credential/session.
export async function readAuthenticatedWorkOrder(options={}){
 if(options.enabled!==true)return projectOwnedWorkOrderPreview(null);
 const {request,appSecret,db,submissionId,sourceRevision,binding}=options;
 const now=options.now??Date.now,makeNonce=options.makeNonce??(()=>randomBytes(24).toString('base64url'));
 const context=customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce});
 const owned=()=>context.readOwnedSource({submissionId,customerGid:context.identity.customerGid});
 await owned();context.verify();
 const receipt=await db.prepare(`SELECT quote_revision,operation_id FROM jill_work_quote_acceptances
  WHERE shop=? AND submission_id=? AND customer_gid=?`).bind(context.identity.shop,submissionId,context.identity.customerGid).first();
 if(!receipt)return projectOwnedWorkOrderPreview(null);
 const load=()=>readAcceptedWorkQuoteForDraft({db,submissionId,revision:receipt.quote_revision,operationId:receipt.operation_id,nowMs:now(),readAuthorizedSource:owned});
 const accepted=await load();context.verify();
 if(accepted.commerceState!=='draft_linked'||!accepted.orderGid)return projectOwnedWorkOrderPreview(null);
 // The existing authorized SDK reader is required; no fallback to client IDs,
 // stored payment labels, connector authority or another Shopify client.
 if(!options.merchant)return projectOwnedWorkOrderPreview(null);
 const read=await readAuthorizedAcceptedWorkOrder({...options,...options.merchant,
  enabled:true,request:options.merchant.request,db,submissionId,quoteRevision:receipt.quote_revision,operationId:receipt.operation_id,
  sourceRevision,binding,now,makeNonce});
 context.verify();
 const current=await load();context.verify();
 if(read.state!=='verified_match')return projectOwnedWorkOrderPreview(null);
 const o=read.order;
 if(current.commerceState!=='draft_linked'||current.hash!==accepted.hash||current.orderGid!==accepted.orderGid||
   o.shop!==context.identity.shop||o.customer_gid!==context.identity.customerGid||o.submission_id!==submissionId||
   o.id!==accepted.orderGid||o.draft_gid!==accepted.draftGid||o.quote_hash!==accepted.hash||
   o.quote_revision!==receipt.quote_revision||o.operation_id!==receipt.operation_id)deny();
 return projectOwnedWorkOrderPreview(read);
}


// Explicit signing is separate from Accept; optional one-charge consent is a
// second action. Existing Customer Account verification/ownership is reused.
// No route, customer operation flag, provider or booking execution is enabled.
export async function recordAuthenticatedWorkAgreementAction({enabled=false,request,appSecret,db,submissionId,sourceRevision,binding,action,operationId,documentHash,consent,amountCents,currency,chargeAtMs,paymentMethodReference,verifyPaymentMethod,targetOperationId,now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url')}={}){
 if(enabled!==true)return off();
 const context=customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce});
 const checkedNow=()=>{context.verify();return now();};
 const {createHQWorkBookingStorage}=await import('./work-event-resources.mjs');
 const storage=createHQWorkBookingStorage({enabled:true,db,now:checkedNow});
 const result=await recordWorkEventAgreementAction({storage,submissionId,...context,action,operationId,documentHash,consent,amountCents,currency,chargeAtMs,paymentMethodReference,verifyPaymentMethod,targetOperationId,validUntilMs:context.validUntilMs,now:checkedNow});
 context.verify();return result;
}


export async function readAuthenticatedWorkEventAgreementDocument({enabled=false,request,appSecret,db,submissionId,sourceRevision,binding,now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url')}={}){
 if(enabled!==true)return off();
 const context=customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce});
 const checkedNow=()=>{context.verify();return now();};
 const {createHQWorkBookingStorage}=await import('./work-event-resources.mjs');
 const storage=createHQWorkBookingStorage({enabled:true,db,now:checkedNow});
 const result=await readWorkEventAgreementDocument({storage,submissionId,...context,now:checkedNow});context.verify();return result;
}
