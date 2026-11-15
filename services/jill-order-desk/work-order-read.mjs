import {WORK_ORDER_FINANCIAL,WORK_ORDER_FULFILLMENT,WORK_FULFILLMENT_STATUS} from '../../shared/work-owned-quote-preview.mjs';
// Private native Shopify order/fulfillment query. No independent status store,
// customer route, financial command or fulfillment authority.
import {JILL_WORK_MERCHANT_SHOP as SHOP} from '../../backend/jill-merchant-auth.mjs';
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {readWorkAdminQuery,verifyWorkAdminIdentity} from './work-draft-order-read.mjs';
import {WORK_QUOTE_SHOP_QUERY,workQuoteMoneyCents} from './work-quote-calculation.mjs';
import {workDraftOrderCorrelation,prepareAcceptedWorkDraftCalculation} from './work-quote-commerce-handoff.mjs';
const bag='{ shopMoney { amount currencyCode } presentmentMoney { amount currencyCode } }';
export const WORK_ORDER_READ=`query JillWorkAcceptedOrderRead($id: ID!) {
 shop { myshopifyDomain currencyCode } currentAppInstallation { app { apiKey } }
 draftOrder(id: $id) { id customer { id } tags customAttributes { key value }
  order { id customer { id } currencyCode cancelledAt displayFinancialStatus displayFulfillmentStatus
   originalTotalPriceSet ${bag} currentTotalPriceSet ${bag}
   lineItems(first: 21) { nodes { id variant { id } quantity customAttributes { key value }
    originalTotalSet ${bag} } pageInfo { hasNextPage } }
   fulfillments(first: 21) { id status trackingInfo(first: 6) { company number }
    fulfillmentLineItems(first: 21) { nodes { quantity lineItem { id } } pageInfo { hasNextPage } }
   }
  }
 }
}`;
// Opt-in amount observation; legacy order/fulfillment projections stay unchanged.
export const WORK_ORDER_PAYMENT_READ=WORK_ORDER_READ.replace('originalTotalPriceSet',`netPaymentSet ${bag} totalOutstandingSet ${bag} updatedAt originalTotalPriceSet`);
const paymentProofs=new WeakMap();
export function verifiedWorkOrderPayment(result){return paymentProofs.get(result)??null;}
const FINANCIAL=new Set(WORK_ORDER_FINANCIAL);
const FULFILLMENT=new Set(WORK_ORDER_FULFILLMENT);
const STATUS=new Set(WORK_FULFILLMENT_STATUS);
const gid=(type,id)=>new RegExp('^gid://shopify/'+type+'/[1-9][0-9]*$').test(id||'');
const fail=state=>{throw Error(state);};
const outcome=(state,order=null)=>Object.freeze({state,order,can_create_order:false,can_invoice:false,can_charge_customer:false,can_book_event:false});
const nodes=connection=>{if(!Array.isArray(connection?.nodes)||connection.nodes.length>20||connection.pageInfo?.hasNextPage!==false)fail('mismatch');return connection.nodes;};
function attributes(values){
 if(!Array.isArray(values)||values.length>32||values.some(x=>typeof x?.key!=='string'||x.key.length>100||typeof x.value!=='string'||x.value.length>512)||new Set(values.map(x=>x.key)).size!==values.length)fail('mismatch');
 return Object.fromEntries(values.map(x=>[x.key,x.value]));
}
function project(draft,accepted){
 const t=accepted.terms,c=workDraftOrderCorrelation({accepted}),prepared=prepareAcceptedWorkDraftCalculation({accepted});
 if(draft.id!==accepted.draftGid||draft.customer?.id!==t.customer_gid||!Array.isArray(draft.tags)||draft.tags.length>250||!draft.tags.includes(c.tag))fail('mismatch');
 const stamp=attributes(draft.customAttributes);
 if(c.customAttributes.some(x=>stamp[x.key]!==x.value))fail('mismatch');
 if(!Object.hasOwn(draft,'order'))fail('upstream_unavailable');
 if(draft.order===null){if(accepted.orderGid)fail('mismatch');return null;}
 const o=draft.order;
 if(!gid('Order',o.id)||(accepted.orderGid&&o.id!==accepted.orderGid)||o.customer?.id!==t.customer_gid||o.currencyCode!==t.currency||
  !FINANCIAL.has(o.displayFinancialStatus)||!FULFILLMENT.has(o.displayFulfillmentStatus)||
  workQuoteMoneyCents(o.originalTotalPriceSet)!==t.totals.total_cents)fail('mismatch');
 if(o.cancelledAt!==null&&(typeof o.cancelledAt!=='string'||o.cancelledAt.length>40||!/^\d{4}-\d{2}-\d{2}T/.test(o.cancelledAt)||!Number.isFinite(Date.parse(o.cancelledAt))))fail('mismatch');
 const currentTotal=workQuoteMoneyCents(o.currentTotalPriceSet); // Refund/edit facts stay native; never infer paid from totals.
 const lines=nodes(o.lineItems),seen=new Set();
 if(lines.length!==t.lines.length)fail('mismatch');
 for(const l of lines){
  const expected=prepared.variables.input.lineItems.find(x=>x.variantId===l.variant?.id);
  const original=t.lines.find(x=>x.variant_id===l.variant?.id);
  if(!gid('LineItem',l.id)||seen.has(l.id)||!expected||!original||l.quantity!==original.quantity||workQuoteMoneyCents(l.originalTotalSet)!==original.subtotal_cents)fail('mismatch');
  seen.add(l.id);const actual=attributes(l.customAttributes);
  if(JSON.stringify(Object.entries(actual).sort())!==JSON.stringify(Object.entries(attributes(expected.customAttributes??[])).sort()))fail('mismatch');
 }
 if(new Set(lines.map(x=>x.variant.id)).size!==lines.length)fail('mismatch');
 if(!Array.isArray(o.fulfillments)||o.fulfillments.length>20)fail('mismatch');
 const fulfillmentIds=new Set();
 const fulfillments=o.fulfillments.map(f=>{
  if(!gid('Fulfillment',f.id)||fulfillmentIds.has(f.id)||!STATUS.has(f.status)||!Array.isArray(f.trackingInfo)||f.trackingInfo.length>5)fail('mismatch');
  fulfillmentIds.add(f.id);const itemIds=new Set();
  const items=nodes(f.fulfillmentLineItems).map(x=>{
   const line=lines.find(l=>l.id===x.lineItem?.id);
   if(!line||itemIds.has(line.id)||!Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>line.quantity)fail('mismatch');
   itemIds.add(line.id);return {line_item_gid:line.id,quantity:x.quantity};
  });
  const tracking=f.trackingInfo.map(x=>{
   if(![x.company,x.number].every(v=>v===null||(typeof v==='string'&&v.length<=256&&!/[\x00-\x1f]/.test(v))))fail('mismatch');
   return {company:x.company,number:x.number};
  });
  return {id:f.id,status:f.status,tracking,items};
 });
 return Object.freeze({shop:SHOP,quote_revision:t.revision,cancelled_at:o.cancelledAt,id:o.id,draft_gid:draft.id,customer_gid:t.customer_gid,submission_id:t.submission_id,
  quote_hash:accepted.hash,operation_id:accepted.operationId,currency:o.currencyCode,
  financial_status:o.displayFinancialStatus,fulfillment_status:o.displayFulfillmentStatus,
  original_total_cents:t.totals.total_cents,current_total_cents:currentTotal,fulfillments});
}
export async function readAuthorizedWorkOrder({enabled=false,request,authenticate,db,readExpected,deadlineMs=10000,includePaymentAmounts=false,now=Date.now}={}){
 if(enabled!==true)return outcome('not_enabled');
 let sdk;try{sdk=await authenticate.admin(request);}catch{return outcome('permission_denied');}
 const authorize=()=>readWorkMerchantPermission({db,session:sdk.session,action:'order.read'});
 try{
  const access=await authorize();if(!access.allowed||access.role!=='owner')fail(access.code==='authority_unavailable'?'upstream_unavailable':'permission_denied');
  verifyWorkAdminIdentity(await readWorkAdminQuery(sdk.admin,WORK_QUOTE_SHOP_QUERY,{},deadlineMs));
  const expected=structuredClone(await readExpected());
  if(expected.commerceState!=='draft_linked'||!gid('DraftOrder',expected.draftGid))fail('mismatch');
  prepareAcceptedWorkDraftCalculation({accepted:expected});
  const result=await readWorkAdminQuery(sdk.admin,includePaymentAmounts?WORK_ORDER_PAYMENT_READ:WORK_ORDER_READ,{id:expected.draftGid},deadlineMs);verifyWorkAdminIdentity(result);
  if(!Object.hasOwn(result.data,'draftOrder')||result.data.draftOrder===null)fail('upstream_unavailable');
  let order;try{order=project(result.data.draftOrder,expected);}catch(error){if(error?.message==='upstream_unavailable')throw error;fail('mismatch');}
  const current=await readExpected(),permission=await authorize();
  if(!permission.allowed||permission.role!=='owner'||permission.staffId!==access.staffId)fail('permission_denied');
  if(current.commerceState!=='draft_linked'||current.hash!==expected.hash||current.operationId!==expected.operationId||current.draftGid!==expected.draftGid||
   (current.orderGid&&current.orderGid!==order?.id))fail('mismatch');
  const response=order?outcome('verified_match',order):outcome('awaiting_order');
  if(includePaymentAmounts&&order){
   const native=result.data.draftOrder.order,net=workQuoteMoneyCents(native.netPaymentSet),outstanding=workQuoteMoneyCents(native.totalOutstandingSet);
   if(order.cancelled_at!==null||order.current_total_cents!==order.original_total_cents||net+outstanding!==order.original_total_cents||!Number.isSafeInteger(Date.parse(native.updatedAt)))fail('mismatch');
   paymentProofs.set(response,Object.freeze({...order,net_paid_cents:net,outstanding_cents:outstanding,updated_at_ms:Date.parse(native.updatedAt),observed_at_ms:now()}));
  }
  return response;
 }catch(error){return outcome(['wrong_shop','permission_denied','mismatch'].includes(error?.message)?error.message:'upstream_unavailable');}
}

// One invocation, one authenticated read snapshot. No process-global cache;
// concurrent reconciliations cannot overwrite each other's pending readbacks.
export function workOrderReconciliationReaders({readback}={}){
 let observed;
 return {
  readDraft:async id=>{
   observed=await readback();
   if(observed?.state==='mismatch'||observed?.state==='wrong_shop')fail('work_order_read_conflict');
   if(observed?.state==='awaiting_order')return {id,order_gid:null};
   if(observed?.state!=='verified_match')fail('work_order_read_unavailable');
   if(observed.order?.draft_gid!==id)fail('work_order_read_conflict');
   return {id,order_gid:observed.order.id};
  },
  readOrder:async id=>{
   if(observed?.state!=='verified_match')fail('work_order_read_unavailable');
   if(observed.order?.id!==id)fail('work_order_read_conflict');
   return observed.order;
  },
 };
}
