// Customer-facing read-only projection of readOwnedWorkQuote's already
// authenticated response. Never read customer identity/email from browser.
// No quote approval, invoice or message operation is initiated here.
const GID=/^gid:\/\/shopify\/ProductVariant\/[1-9][0-9]*$/;
const HASH=/^[0-9a-f]{64}$/;
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const error=()=>{throw Error('unverified_owned_quote');};
export function projectOwnedWorkQuotePreview(result){
  if(!object(result)||!['no_quote','source_changed','available','expired','accepted'].includes(result.state))error();
  if(['no_quote','source_changed'].includes(result.state)){
    if(result.quote!==null)return error();
    return Object.freeze({state:result.state,quote:null,can_accept:false,
      can_invoice:false,can_create_order:false});
  }
  const q=result.quote;
  if(!object(q)||!Number.isSafeInteger(q.revision)||q.revision<1||q.revision>100||
    !HASH.test(q.hash||'')||q.currency!=='USD'||
    !Number.isSafeInteger(q.expires_at_ms)||q.expires_at_ms<1||
    !['pickup','shipping'].includes(q.fulfillment)||
    !Array.isArray(q.lines)||q.lines.length<1||q.lines.length>20||
    !object(q.totals))error();
  const lines=q.lines.map(line=>{
    if(!object(line)||!GID.test(line.variant_id||'')||
      !Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>999||
      !money(line.subtotal_cents)||typeof line.options!=='string'||line.options.length>500)
      error();
    return Object.freeze({quantity:line.quantity,subtotal_cents:line.subtotal_cents});
  });
  const {items_cents,shipping_cents,tax_cents,discount_cents,total_cents}=q.totals;
  if(![items_cents,shipping_cents,tax_cents,discount_cents,total_cents].every(money)||
    lines.reduce((n,x)=>n+x.subtotal_cents,0)!==items_cents||
    items_cents+shipping_cents+tax_cents-discount_cents!==total_cents)error();
  let decision=null;
  if(result.decision!==undefined){
    const d=result.decision;
    if(!object(d)||!['accept','request_changes','decline'].includes(d.kind)||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(d.operation_id||'')||
      d.revision!==q.revision||d.hash!==q.hash)error();
    decision=Object.freeze({kind:d.kind,operation_id:d.operation_id,revision:d.revision,hash:d.hash});
  }
  // Address, Shopify Customer GID, codes and original personalization values
  // are deliberately NOT copied into this compact inbox card.
  return Object.freeze({state:result.state,...(decision?{decision}:{}),quote:Object.freeze({
    revision:q.revision,hash:q.hash,currency:'USD',expires_at_ms:q.expires_at_ms,
    fulfillment:q.fulfillment,lines:Object.freeze(lines),
    totals:Object.freeze({items_cents,shipping_cents,tax_cents,discount_cents,total_cents}),
  }),can_accept:false,can_invoice:false,can_create_order:false});
}

// One native status vocabulary for private verification and public projection.
export const WORK_ORDER_FINANCIAL=Object.freeze('AUTHORIZED EXPIRED PAID PARTIALLY_PAID PARTIALLY_REFUNDED PENDING REFUNDED VOIDED'.split(' '));
export const WORK_ORDER_FULFILLMENT=Object.freeze('FULFILLED IN_PROGRESS ON_HOLD OPEN PARTIALLY_FULFILLED PENDING_FULFILLMENT REQUEST_DECLINED RESTOCKED SCHEDULED UNFULFILLED'.split(' '));
export const WORK_FULFILLMENT_STATUS=Object.freeze('CANCELLED ERROR FAILURE OPEN PENDING SUCCESS'.split(' '));
export function projectOwnedWorkOrderPreview(result){
 if(result?.state!=='verified_match')return Object.freeze({state:'unavailable',order:null});
 const o=result.order;
 if(!object(o)||!/^gid:\/\/shopify\/Order\/[1-9][0-9]*$/.test(o.id||'')||o.currency!=='USD'||
  !WORK_ORDER_FINANCIAL.includes(o.financial_status)||!WORK_ORDER_FULFILLMENT.includes(o.fulfillment_status)||
  !money(o.current_total_cents)||(o.cancelled_at!==null&&(typeof o.cancelled_at!=='string'||!Number.isFinite(Date.parse(o.cancelled_at))))||
  !Array.isArray(o.fulfillments)||o.fulfillments.length>20)error();
 const fulfillments=o.fulfillments.map(f=>{
  if(!WORK_FULFILLMENT_STATUS.includes(f?.status)||!Array.isArray(f.tracking)||f.tracking.length>5)error();
  return Object.freeze({status:f.status,tracking:Object.freeze(f.tracking.map(t=>{
   if(![t?.company,t?.number].every(x=>x===null||(typeof x==='string'&&x.length<=256&&!/[\x00-\x1f]/.test(x))))error();
   return Object.freeze({company:t.company,number:t.number});
  }))});
 });
 return Object.freeze({state:'verified_match',order:Object.freeze({id:o.id,currency:o.currency,
  financial_status:o.financial_status,fulfillment_status:o.fulfillment_status,cancelled_at:o.cancelled_at,
  current_total_cents:o.current_total_cents,fulfillments:Object.freeze(fulfillments),orders_url:'shopify:customer-account/orders'})});
}
