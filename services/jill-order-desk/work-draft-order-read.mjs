// Private, default-OFF read adapter. No route, endpoint, credential, mutation,
// customer presentation or create retry. IDs come only from readExpected's
// canonical accepted-intent/observed-ID loader, never request params or URLs.
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {JILL_WORK_MERCHANT_SHOP as SHOP,JILL_WORK_MERCHANT_CLIENT_ID as APP} from '../../backend/jill-merchant-auth.mjs';
import {WORK_QUOTE_SHOP_QUERY,projectWorkQuoteCalculation,workQuoteMoneyCents} from './work-quote-calculation.mjs';
import {agreementHash,normalizeWorkQuoteAddress} from './work-quote-agreement.mjs';
import {prepareAcceptedWorkDraftCalculation,workDraftOrderCorrelation} from './work-quote-commerce-handoff.mjs';
const GID=/^gid:\/\/shopify\/DraftOrder\/[1-9][0-9]*$/;
const identity='shop { myshopifyDomain currencyCode } currentAppInstallation { app { apiKey } }';
const bag='{ shopMoney { amount currencyCode } presentmentMoney { amount currencyCode } }';
const fields=`id ready currencyCode presentmentCurrencyCode customer { id }
 acceptAutomaticDiscounts allowDiscountCodesInCheckout allVariantPricesOverridden taxesIncluded
 appliedDiscount { value } discountCodes warnings { __typename } tags customAttributes { key value }
 shippingAddress { address1 address2 city provinceCode zip countryCode: countryCodeV2 firstName lastName }
 shippingLine { title }
 lineItems(first: 21) { nodes {
  variant { id } quantity custom customAttributes { key value } components { id }
  priceOverride { amount currencyCode } appliedDiscount { value } originalTotalSet ${bag}
 } pageInfo { hasNextPage } }
 totalShippingPriceSet ${bag} totalTaxSet ${bag} totalDiscountsSet ${bag} totalPriceSet ${bag}`;
export const WORK_DRAFT_ORDER_READ=`query JillWorkDraftRead($id: ID!) {
 ${identity} draftOrder(id: $id) { ${fields} }
}`;
export const WORK_DRAFT_INVOICE_READ=`query JillWorkDraftInvoiceRead($id: ID!) {
 ${identity} draftOrder(id: $id) { ${fields} status email invoiceSentAt order { id } }
}`;
export const WORK_DRAFT_ORDER_FIND=`query JillWorkDraftFind($query: String!) {
 ${identity} draftOrders(first: 2, query: $query, sortKey: ID) {
  nodes { ${fields} } pageInfo { hasNextPage }
 }
}`;
const outcome=(state,draft=null)=>Object.freeze({state,draft,
 can_create_order:false,can_invoice:false,can_charge_customer:false,can_book_event:false});
const fail=state=>{throw Error(state);};
export function verifyWorkAdminIdentity(result){
 if(typeof result.data?.shop?.myshopifyDomain!=='string'||
  typeof result.data.shop.currencyCode!=='string'||typeof result.data.currentAppInstallation?.app?.apiKey!=='string')fail('upstream_unavailable');
 if(result.data.shop.myshopifyDomain!==SHOP)fail('wrong_shop');
 if(result.data.currentAppInstallation.app.apiKey!==APP)fail('permission_denied');
 if(result.data.shop.currencyCode!=='USD')fail('mismatch');
}
// Stream and time bounds apply to both SDK response headers and body; a
// partial/failed GraphQL response is never absence and raw errors never escape.
// Shared bounded response parsing performs no I/O or authorization itself.
export async function readWorkAdminJsonResponse(response,{signal}={}){
 let reader;
 const cancel=()=>{reader?.cancel().catch(()=>{});};
 if(signal?.aborted)fail('upstream_unavailable');
 signal?.addEventListener('abort',cancel,{once:true});
 try{
  if(response?.status===401||response?.status===403)fail('permission_denied');
  if(!response?.ok)fail('upstream_unavailable');
  const length=response.headers?.get('content-length');
  if(length!=null&&(!/^\d+$/.test(length)||Number(length)>65536))fail('upstream_unavailable');
  reader=response.body?.getReader();if(!reader)fail('upstream_unavailable');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>65536||chunks.length>=1024)fail('upstream_unavailable');chunks.push(value);
  }}finally{reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.byteLength;}
  let result;try{result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{fail('upstream_unavailable');}
  if(result?.errors!==undefined&&(!Array.isArray(result.errors)||result.errors.length)){
   if(Array.isArray(result.errors)&&result.errors.some(error=>error?.extensions?.code==='ACCESS_DENIED'))fail('permission_denied');
   fail('upstream_unavailable');
  }
  if(!result?.data)fail('upstream_unavailable');return result;
 }finally{signal?.removeEventListener('abort',cancel);cancel();}
}
// Reusable read-only SDK transport. Mutation documents cannot use this path.
export async function readWorkAdminQuery(admin,operation,variables,deadlineMs=10000){
 if(typeof operation!=='string'||!/^\s*query\b/.test(operation)||/\b(?:mutation|subscription)\b/.test(operation)||
   !Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>10000)fail('upstream_unavailable');
 const controller=new AbortController();let timer;
 try{return await Promise.race([(async()=>readWorkAdminJsonResponse(
   await admin.graphql(operation,{variables,tries:1,signal:controller.signal}),{signal:controller.signal}))(),
   new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('upstream_unavailable'));},deadlineMs);})]);}
 finally{clearTimeout(timer);controller.abort();}
}
function projectDraft({draft,accepted,expectedId,nowMs}){
 const t=accepted.terms,prepared=prepareAcceptedWorkDraftCalculation({accepted});
 const correlation=workDraftOrderCorrelation({accepted});
 if(!GID.test(draft?.id||'')||(expectedId&&draft.id!==expectedId))fail('mismatch');
 if(draft.ready!==true)fail('upstream_unavailable');
 if(draft.allowDiscountCodesInCheckout!==false||draft.allVariantPricesOverridden!==true||draft.appliedDiscount!==null||
  !Array.isArray(draft.customAttributes)||draft.customAttributes.length>32||
  draft.customAttributes.some(a=>typeof a?.key!=='string'||a.key.length>100||typeof a.value!=='string'||a.value.length>512)||
  new Set(draft.customAttributes.map(a=>a.key)).size!==draft.customAttributes.length||
  !Array.isArray(draft.tags)||draft.tags.length>250||!draft.tags.includes(correlation.tag))fail('mismatch');
 const attributes=Object.fromEntries(draft.customAttributes.map(a=>[a.key,a.value]));
 if(correlation.customAttributes.some(a=>attributes[a.key]!==a.value))fail('mismatch');
 if(!Array.isArray(draft.lineItems?.nodes)||draft.lineItems.nodes.length>20||draft.lineItems.pageInfo?.hasNextPage!==false)fail('mismatch');
 for(const line of draft.lineItems.nodes){
  const expected=prepared.intent.lines.find(x=>x.variant_id===line.variant?.id);
  if(!expected||!Array.isArray(line.components)||line.components.length||line.appliedDiscount!==null||
   workQuoteMoneyCents({shopMoney:line.priceOverride,presentmentMoney:line.priceOverride})!==expected.unit_price_cents)fail('mismatch');
 }
 const address=normalizeWorkQuoteAddress(draft.shippingAddress);
 if(agreementHash(address)!==t.address_sha256||draft.shippingLine?.title!==t.shipping_title)fail('mismatch');
 // Reuse the canonical native projection and immutable agreement validator.
 // Never replace missing native facts with expected customer/line/totals claims.
 const calculated=projectWorkQuoteCalculation({prepared,nowMs,result:{data:{draftOrderCalculate:{userErrors:[],calculatedDraftOrder:{
  currencyCode:draft.currencyCode,presentmentCurrencyCode:draft.presentmentCurrencyCode,customer:draft.customer,
  taxesIncluded:draft.taxesIncluded,acceptAutomaticDiscounts:draft.acceptAutomaticDiscounts,
  discountCodes:draft.discountCodes,warnings:draft.warnings,lineItems:draft.lineItems.nodes,
  totalShippingPriceSet:draft.totalShippingPriceSet,totalTaxSet:draft.totalTaxSet,
  totalDiscountsSet:draft.totalDiscountsSet,totalPriceSet:draft.totalPriceSet,
 }}}}});
 // Recovery may be after expiry. Compare the reconstructed terms directly;
 // expiry is a create gate, never permission to lose an existing draft link.
 const actual={...t,lines:calculated.calculation.lines,totals:{items_cents:calculated.calculation.lines.reduce((n,l)=>n+l.subtotal_cents,0),
  shipping_cents:calculated.calculation.shipping_cents,tax_cents:calculated.calculation.tax_cents,
  discount_cents:calculated.calculation.discount_cents,total_cents:calculated.calculation.total_cents},address};
 if(agreementHash(actual)!==accepted.hash)fail('mismatch');
 return Object.freeze({id:draft.id,customer_gid:actual.customer_gid,submission_id:actual.submission_id,
  operation_id:accepted.operationId,quote_hash:accepted.hash,input_sha256:prepared.input_sha256,
  address_sha256:prepared.address_sha256,currency:actual.currency,address,
  shipping_title:actual.shipping_title,fulfillment:actual.fulfillment,lines:actual.lines,totals:actual.totals,
  reward:actual.reward===null?null:{...actual.reward}});
}

export async function readAuthorizedWorkDraftOrder({enabled=false,request,authenticate,db,
 readExpected,now=Date.now,deadlineMs=10000,includeInvoice=false}={}){
 if(enabled!==true)return outcome('not_enabled');
 if(!Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>10000)return outcome('upstream_unavailable');
 let sdk;
 try{sdk=await authenticate.admin(request);}catch{return outcome('permission_denied');}
 const authorize=()=>readWorkMerchantPermission({db,session:sdk.session,action:includeInvoice?'invoice.read':'draft.read'});
 const access=await authorize();
 if(!access.allowed||access.role!=='owner')return outcome(access.code==='authority_unavailable'?'upstream_unavailable':'permission_denied');
 try{
  const identity=await readWorkAdminQuery(sdk.admin,WORK_QUOTE_SHOP_QUERY,{},deadlineMs);verifyWorkAdminIdentity(identity);
  const accepted=structuredClone(await readExpected());
  if(!['creating_draft','needs_reconciliation','draft_linked'].includes(accepted.commerceState))fail('mismatch');
  prepareAcceptedWorkDraftCalculation({accepted});
  const expectedId=accepted.draftGid;
  if(expectedId!==null&&!GID.test(expectedId||''))fail('mismatch');
  const correlation=workDraftOrderCorrelation({accepted});
  const result=await readWorkAdminQuery(sdk.admin,expectedId?(includeInvoice?WORK_DRAFT_INVOICE_READ:WORK_DRAFT_ORDER_READ):WORK_DRAFT_ORDER_FIND,
   expectedId?{id:expectedId}:{query:'tag:"'+correlation.tag+'"'},deadlineMs);
  verifyWorkAdminIdentity(result);
  let draft;
  if(expectedId){if(!Object.hasOwn(result.data,'draftOrder'))fail('upstream_unavailable');draft=result.data.draftOrder;}
  else{
   const connection=result.data.draftOrders;
   if(!Array.isArray(connection?.nodes)||typeof connection.pageInfo?.hasNextPage!=='boolean')fail('upstream_unavailable');
   if(connection.nodes.length>1||connection.pageInfo.hasNextPage)fail('mismatch');
   draft=connection.nodes[0]??null;
  }
  let projected;
  if(draft!==null){try{projected=projectDraft({draft,accepted,expectedId,nowMs:now()});}
   catch(error){if(error?.message==='upstream_unavailable')throw error;fail('mismatch');}}
  if(includeInvoice){
   if(!expectedId||!projected||!['OPEN','INVOICE_SENT','COMPLETED'].includes(draft.status)||
     typeof draft.email!=='string'||draft.email.length>254||!/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(draft.email)||
     (draft.invoiceSentAt!==null&&(typeof draft.invoiceSentAt!=='string'||!Number.isFinite(Date.parse(draft.invoiceSentAt))))||
     !(draft.order===null||/^gid:\/\/shopify\/Order\/[1-9][0-9]*$/.test(draft.order?.id||'')))fail('mismatch');
   projected=Object.freeze({...projected,invoice:Object.freeze({status:draft.status,recipient:draft.email,
    sent_at:draft.invoiceSentAt,order_gid:draft.order?.id??null})});
  }
  const current=await readExpected();
  prepareAcceptedWorkDraftCalculation({accepted:current});
  if(!['creating_draft','needs_reconciliation','draft_linked'].includes(current.commerceState))fail('mismatch');
  const permission=await authorize();
  if(!permission.allowed||permission.role!=='owner'||permission.staffId!==access.staffId)
   fail(permission.code==='authority_unavailable'?'upstream_unavailable':'permission_denied');
  if(current.hash!==accepted.hash||current.operationId!==accepted.operationId||
   (current.draftGid!==null&&current.draftGid!==(projected?.id??expectedId)))fail('mismatch');
  return projected?outcome('verified_match',projected):outcome('not_found');
 }catch(error){return outcome(['wrong_shop','permission_denied','mismatch'].includes(error?.message)?error.message:'upstream_unavailable');}
}

// Thin translation into the existing single-create owner's callback contract.
// Failures throw/hold; even a successful empty lookup grants NO create retry.
export function workDraftReconciliationReaders({readback}){
 const verified=async()=>{const result=await readback();
  if(result.state==='not_found')return null;
  if(result.state!=='verified_match')throw Error(result.state==='mismatch'?'work_draft_read_mismatch':'work_draft_read_unconfirmed');
  return result.draft;};
 return Object.freeze({findDrafts:async({submissionId,quoteHash})=>{
  const draft=await verified();if(!draft)return [];
  if(draft.submission_id!==submissionId||draft.quote_hash!==quoteHash)throw Error('work_draft_read_unconfirmed');
  return [{id:draft.id}];
 },readDraft:async id=>{const draft=await verified();
  if(!draft||draft.id!==id)throw Error('work_draft_read_unconfirmed');return draft;
 }});
}
