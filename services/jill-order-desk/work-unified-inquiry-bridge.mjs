// JILL WORK — source-only shared intake boundary for Custom Orders + Contact Us.
// This module is NOT an ingress endpoint and cannot authenticate Shopify,
// Google or a merchant. Caller authentication and durable canonical recording
// remain separate, mandatory prerequisites. No email/name ownership inference.
import {createHmac,timingSafeEqual} from 'node:crypto';

const SHOP='jill-work.myshopify.com';
const ID=/^[A-Za-z0-9._:-]{8,128}$/;
const GID=/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/;
const HASH=/^[a-f0-9]{64}$/;
const NONCE=/^[A-Za-z0-9_-]{32}$/;
const TYPES=Object.freeze({
 custom_order:'google_work_qa',
 contact:'shopify_contact_bridge',
});
const FIELDS=['version','operation','shop','kind','source',
 'submission_id','source_revision','record_sha256',
 'owner_customer_gid','recorded_at_ms','nonce','signature'];
const noActions=Object.freeze({
 can_send_reply:false,can_publish_quote:false,can_invoice:false,
 can_create_order:false,can_charge_customer:false,
 can_mark_delivered:false,
});
const held=reason=>Object.freeze({state:'held',reason,...noActions});
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
// Scope positive decisions to receipt objects minted by THIS verifier;
// caller-supplied lookalikes may not authorize even a display projection.
const verifiedReceipts=new WeakSet();
const valid=x=>typeof x==='string'&&x.length>0;
const canonical=r=>[
 'jill_unified_intake_receipt_v1',r.shop,r.kind,r.source,
 r.submission_id,String(r.source_revision),r.record_sha256,
 r.owner_customer_gid??'',String(r.recorded_at_ms),r.nonce,
].join('\n');
export function verifyWorkUnifiedInquiryReceipt({
 source,secret,nonce,nowMs=Date.now(),expectedKind,expectedId,
}={}){
 if(!plain(source)||Object.keys(source).length!==FIELDS.length||
    !FIELDS.every(key=>Object.hasOwn(source,key))||
    source.version!==1||source.operation!=='jill.work.intake.receipt.v1'||
    source.shop!==SHOP||!Object.hasOwn(TYPES,source.kind)||
    source.source!==TYPES[source.kind]||
    (expectedKind!==undefined&&expectedKind!==source.kind)||
    !ID.test(source.submission_id||'')||
    (expectedId!==undefined&&expectedId!==source.submission_id)||
    !Number.isSafeInteger(source.source_revision)||
    source.source_revision<1||source.source_revision>100||
    !HASH.test(source.record_sha256||'')||
    !(source.owner_customer_gid===null||GID.test(source.owner_customer_gid||''))||
    !Number.isSafeInteger(source.recorded_at_ms)||
    !Number.isSafeInteger(nowMs)||nowMs<=0||
    source.recorded_at_ms>nowMs||nowMs-source.recorded_at_ms>120000||
    !NONCE.test(nonce||'')||source.nonce!==nonce||
    !HASH.test(source.signature||'')||
    !valid(secret)||secret.length<32)
   return held('signed_intake_receipt_unverified');
 const expected=createHmac('sha256',secret)
  .update(canonical(source),'utf8').digest();
 const supplied=Buffer.from(source.signature,'hex');
 if(supplied.length!==expected.length||
    !timingSafeEqual(expected,supplied))
  return held('signed_intake_receipt_unverified');
 // A signed CONTACT receipt requires a future server-side canonical
 // intake bridge. Shopify's native email-only contact form cannot issue it.
 const proof=Object.freeze({
  state:'verified_source_receipt',kind:source.kind,
  submission_id:source.submission_id,source_revision:source.source_revision,
  record_sha256:source.record_sha256,
  owner_customer_gid:source.owner_customer_gid,
  ...noActions,
 });
 verifiedReceipts.add(proof);
 return proof;
}
export function planWorkInquiryVisibility({
 verified,merchantAuthenticated=false,customerAuthenticatedGid=null,
}={}){
 if(!plain(verified)||!verifiedReceipts.has(verified))
  return held('canonical_intake_unverified');
 // Authenticated flags/context MUST come from an independently authorized
 // Shopify Owner/D1 read or signed customer-account JWT, not a browser POST.
 const hq=merchantAuthenticated===true;
 const mine=GID.test(customerAuthenticatedGid||'')&&
   verified.owner_customer_gid!==null&&
   customerAuthenticatedGid===verified.owner_customer_gid;
 // A guest Contact Us submission belongs in the merchant inbox ONLY.
 // Customer email/name/phone/Shopify order-number are NOT ownership proof.
 return Object.freeze({
  state:hq||mine?'display_eligible':'held',
  kind:verified.kind,submission_id:verified.submission_id,
  hq_visible:hq,my_jill_visible:mine,
  shopify_order_link_verified:false,
  customer_reply_enabled:false,
  // This is UI eligibility, not proof of delivery or a commerce permission.
  ...noActions,
 });
}

// Versioned BUSINESS request kinds, not a rewrite of signed v1 wire kinds.
// Discovery is not authorization and never claims an event intake exists.
const noBookingActions=Object.freeze({can_confirm_booking:false,
 can_reschedule_booking:false,can_cancel_booking:false,can_create_calendar_event:false});
const requestOwners=Object.freeze({
 agreement:'work_immutable_agreement',commerce:'shopify',customer:'shopify_customer_account',
 booking:'jill_booking_domain',booking_storage:null,
});
const REQUEST_KINDS=Object.freeze({
 custom_product:Object.freeze({request_kind:'custom_product',request_source:TYPES.custom_order,
  source_read:'verified_receipt_required',intake_adapter:'existing_custom_order',
  guest_visibility:'merchant_only_until_verified_claim',blocker:null}),
 event_service:Object.freeze({request_kind:'event_service',request_source:TYPES.custom_order,
  source_read:'unavailable',intake_adapter:'google_work_qa_event_source_only',guest_visibility:'possession_and_signed_account_required',
  blocker:'event_provider_dispatch_off'}),
});
export function describeWorkCustomRequestKind(kind){
 const known=typeof kind==='string'&&Object.hasOwn(REQUEST_KINDS,kind);
 return Object.freeze({version:1,known,...(known?REQUEST_KINDS[kind]:{
  request_kind:null,request_source:null,source_read:'unavailable',intake_adapter:null,
  guest_visibility:'unavailable',blocker:'unsupported_request_kind'}),
  authorities:requestOwners,calendar_rule:'confirmed_bookings_only',calendar_enabled:false,
  booking_confirmation_policy:'unselected',event_service_quote_adapter:'unavailable',
  ...noActions,...noBookingActions});
}
export function planWorkCustomRequestRead({verified,requestKind='custom_product',
 merchantAuthenticated=false,customerAuthenticatedGid=null}={}){
 const descriptor=describeWorkCustomRequestKind(requestKind);
 const denied=reason=>Object.freeze({version:1,state:'held',reason,
  request_kind:descriptor.request_kind,calendar_event:null,...noActions,...noBookingActions});
 if(!descriptor.known)return denied('unsupported_request_kind');
 if(descriptor.source_read==='unavailable')return denied(descriptor.blocker);
 // Reuse provenance/ownership; no copied proof, contact receipt or caller's
 // selected kind can turn existing product history into event-service intake.
 if(!plain(verified)||!verifiedReceipts.has(verified)||verified.kind!=='custom_order')
  return denied('canonical_product_request_unverified');
 const visibility=planWorkInquiryVisibility({verified,merchantAuthenticated,customerAuthenticatedGid});
 if(visibility.state!=='display_eligible')return denied('request_owner_unverified');
 return Object.freeze({version:1,state:'display_eligible',request_kind:'custom_product',
  request_id:verified.submission_id,source_revision:verified.source_revision,
  hq_visible:visibility.hq_visible,my_jill_visible:visibility.my_jill_visible,
  calendar_event:null,...noActions,...noBookingActions});
}
