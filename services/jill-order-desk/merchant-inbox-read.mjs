// JILL WORK merchant-only read boundary. No customer-account or storefront access.
// Shopify SDK online authentication and D1 staff authorization always precede
// the eventual private Google QA source reader. Source is NOT wired until its
// independent authenticated merchant-list contract is certified.
import {readWorkMerchantPermission} from './merchant-access.mjs';

const SHOP='jill-work.myshopify.com';
const ID=/^[A-Za-z0-9._:-]{8,128}$/;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const STATUSES=new Set([
  'received','reviewing','awaiting_approval','in_production',
  'ready_pickup','on_hold','cancelled','completed',
]);
const INTERNAL=new Set([
  'new','needs_quote','waiting_customer','materials_ordered',
  'proof_revision','printing','assembly','quality_check','ready','none',
]);
const HEADERS=Object.freeze({
  'cache-control':'private, no-store, max-age=0',
  'x-content-type-options':'nosniff',
});

function validTime(value) {
  return typeof value==='string' && value.length<=40 &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    Number.isFinite(Date.parse(value));
}
function safeModel(state,records=[],connected=false,notifications=false) {
  return Object.freeze({
    state,source:'google_qa',requestsConnected:connected,
    // Do not call an unconnected source an empty inbox.
    records:Object.freeze(records),
    ...(notifications?{notification_events_version:1}:{}),
    readOnly:true,invoiceEnabled:false,fulfillmentEnabled:false,
  });
}
function result(status,model) {return Object.freeze({status,headers:HEADERS,model});}

// This is a contract for a FUTURE signed and bounded merchant read, not a
// claim that Google QA currently offers a merchant listing endpoint.
// Only explicitly whitelisted metadata may cross into the embedded UI.
export function projectWorkMerchantInbox(source) {
  if(!source || typeof source!=='object' || Array.isArray(source) ||
    source.version!==1 ||
    source.operation!=='custom_order.merchant.list.result' ||
    source.ok!==true || source.shop!==SHOP || source.complete!==true ||
    !Array.isArray(source.records) || source.records.length>50)
    throw Error('invalid_canonical_merchant_list');
  const notifications=source.notification_events_version===1;
  const seen=new Set();
  const records=source.records.map(item=>{
    const event=item?.request_type==='event';
    if(!item || typeof item!=='object' || Array.isArray(item) ||
      !ID.test(item.submission_id||'') ||
      seen.has(item.submission_id) ||
      !Number.isSafeInteger(item.revision) ||
      item.revision<1 || item.revision>100 ||
      !STATUSES.has(item.customer_status) ||
      !INTERNAL.has(item.internal_status) ||
      !validTime(item.submitted_at) ||
      !validTime(item.updated_at) ||
      typeof item.date_needed!=='string' ||
      (item.date_needed!=='' && !DATE.test(item.date_needed)) ||
      !['pickup','shipping',''].includes(item.fulfillment) ||
      !Number.isSafeInteger(item.item_count) ||
      (event ? item.item_count!==0 || !DATE.test(item.date_needed) || item.fulfillment!=='' :
        item.item_count<1 || item.item_count>500))
      throw Error('invalid_canonical_merchant_record');
    let replies;
    if(notifications){
      if(!Array.isArray(item.customer_reply_events)||item.customer_reply_events.length>=100)
        throw Error('invalid_canonical_merchant_notifications');
      let previous=1;
      replies=Object.freeze(Array.from(item.customer_reply_events,entry=>{
        if(!Array.isArray(entry)||entry.length!==2||!Number.isSafeInteger(entry[0])||
          entry[0]<=previous||entry[0]>item.revision||!validTime(entry[1]))
          throw Error('invalid_canonical_merchant_notifications');
        previous=entry[0];
        return Object.freeze([entry[0],entry[1]]);
      }));
    }
    seen.add(item.submission_id);
    return Object.freeze({
      ...(notifications?{customer_reply_events:replies}:{}),
      ...(event?{request_type:'event'}:{}),
      submission_id:item.submission_id,
      revision:item.revision,
      customer_status:item.customer_status,
      internal_status:item.internal_status,
      submitted_at:item.submitted_at,
      updated_at:item.updated_at,
      date_needed:item.date_needed,
      fulfillment:item.fulfillment,
      item_count:item.item_count,
    });
  });
  return safeModel('ready',records,true,notifications);
}

/** @param {{
  request?:Request,
  authenticate?:{admin:(request:Request)=>Promise<{session:any}>},
  db?:any,
  readCanonicalSource?:(params:{shop:string})=>Promise<any>,
  onTiming?:(name:string,durationMs:number)=>void,
  onPhaseStart?:(name:string)=>void,
  clock?:()=>number,
}} [options] */
export async function loadWorkMerchantInbox({
  request,authenticate,db,readCanonicalSource,
  onTiming=()=>{},onPhaseStart=()=>{},clock=()=>performance.now(),
}={}) {
  if(!request || typeof authenticate?.admin!=='function')
    throw new TypeError('Shopify SDK Admin authentication required');
  // Record duration per verified boundary, never session IDs/PII/secret
  // content. Instrumentation does NOT skip or relax either auth gate.
  let started=clock(),session;
  onPhaseStart('shopify_auth');
  try {
    ({session}=await authenticate.admin(request));
  } finally {onTiming('shopify_auth',Math.max(0,clock()-started));}
  started=clock();
  onPhaseStart('work_owner');
  let access;
  try {
    access=await readWorkMerchantPermission({
      db,session,action:'requests.read',
    });
  } finally {onTiming('work_owner',Math.max(0,clock()-started));}
  if(!access.allowed) {
    const status=access.code==='authority_unavailable'?503:
      access.code==='unauthenticated'?401:403;
    return result(status,safeModel('access_denied'));
  }
  // Initial merchant listing is Owner-only until verified assignment-aware
  // filtering exists; staff roles alone must not receive a full inbox.
  if(access.role!=='owner')
    return result(403,safeModel('access_denied'));
  // Without a signed Google QA merchant feed, show a clearly unavailable
  // source, not fictional zero requests or cached customer account data.
  if(typeof readCanonicalSource!=='function')
    return result(200,safeModel('source_not_connected'));
  started=clock();
  onPhaseStart('google_feed');
  try {
    const source=await readCanonicalSource({shop:SHOP});
    return result(200,projectWorkMerchantInbox(source));
  } catch {
    // No stale data, source internals, customer PII or secret details.
    return result(503,safeModel('source_unavailable'));
  } finally {onTiming('google_feed',Math.max(0,clock()-started));}
}
