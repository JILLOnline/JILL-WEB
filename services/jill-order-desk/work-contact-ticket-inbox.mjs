// WORK HQ Contact Us inbox projection — SOURCE ONLY, not a route.
// Exact Shopify admin Owner + WORK D1 authorization BEFORE ticket reads.
// Contact names, email, phone, message, Customer GIDs and raw JSON never
// leave the server; do not join Contact Us with Custom Orders by email.
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {WORK_MANAGEMENT_FOLDER_ID} from './work-management-folder-contract.mjs';

const SHOP='jill-work.myshopify.com';
export const WORK_CONTACT_SELECTION_LIMIT=5000;
const ID=/^jill:contact:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const REASON=new Set(['existing','shipping','product','custom',
 'pickup','business','website','other']);
const STATUS=new Set(['received','reviewing','waiting_customer','resolved']);
const HEADERS={'cache-control':'private, no-store, max-age=0',
 'x-content-type-options':'nosniff'};
const output=(status,code,extra={})=>Response.json({
 state:status===200?'verified':'held',code,kind:'contact',
 shop:SHOP,...extra,
},{status,headers:HEADERS});
export function projectVerifiedWorkContactInbox(rows,{includeOwnership=false,messagesEnabled=false}={}){
 if(!Array.isArray(rows)||rows.length>51)
  throw Error('invalid_contact_inbox');
 const seen=new Set();
 return Object.freeze({
  records:Object.freeze(rows.slice(0,50).map(row=>{
   if(!row||typeof row!=='object'||Array.isArray(row)||
     !ID.test(row.ticket_id||'')||seen.has(row.ticket_id)||
     !REASON.has(row.reason)||!STATUS.has(row.state)||
     !Number.isSafeInteger(row.revision)||row.revision<1||
     row.revision>100||
     !Number.isSafeInteger(row.created_at_ms)||row.created_at_ms<=0||
     !Number.isSafeInteger(row.updated_at_ms)||
     row.updated_at_ms<row.created_at_ms||
     (includeOwnership&&row.has_owner!==0&&row.has_owner!==1))
    throw Error('invalid_contact_inbox');
   seen.add(row.ticket_id);
   return Object.freeze({
    kind:'contact',ticket_id:row.ticket_id,reason:row.reason,
    status:row.state,revision:row.revision,
    created_at_ms:row.created_at_ms,
    updated_at_ms:row.updated_at_ms,
    customer_reply_enabled:includeOwnership&&messagesEnabled&&row.has_owner===1,
    customer_owner_verified:includeOwnership&&row.has_owner===1,
   });
  })),
  has_more:rows.length>50,
 });
}
/** @param {{
 * request?:Request,
 * enabled?:boolean,
 * authenticate?:{admin:(request:Request)=>Promise<any>},
 * db?:any,
 * includeOwnership?:boolean,
 * messagesEnabled?:boolean,
 * messagesOnly?:boolean,
 * summary?:boolean,
 * page?:number,
 * placement?:string,
 * selection?:boolean,
 * authorize?:typeof readWorkMerchantPermission,
 * }} [options]
 */
export async function readWorkContactTicketInbox({
 request,enabled=false,authenticate,db,
 authorize=readWorkMerchantPermission,includeOwnership=false,messagesEnabled=false,messagesOnly=false,page=0,summary=false,placement,selection=false,
}={}){
 // Future HQ route remains OFF by default.
 if(enabled!==true)return output(503,'not_connected');
 if(request?.method!=='GET')return output(405,'method_not_allowed');
 if(typeof authenticate?.admin!=='function'||
    typeof authorize!=='function'||typeof db?.prepare!=='function')
  return output(503,'source_unavailable');
 let session,access;
 try {
  const origin=new URL(request.url).origin;
  if(request.headers.get('origin')&&
     request.headers.get('origin')!==origin)
   return output(400,'invalid_request');
  const sdk=await authenticate.admin(request);
  session=sdk.session;
  access=await authorize({db,session,action:'requests.read'});
 }catch{return output(403,'access_denied');}
 if(access?.allowed!==true||access.role!=='owner')
  return output(403,'access_denied');
 try{
  const validOwner="substr(owner_customer_gid,1,23)='gid://shopify/Customer/' "+
    "AND length(substr(owner_customer_gid,24))>0 "+
    "AND substr(owner_customer_gid,24) NOT GLOB '*[^0-9]*'";
  const ownership=includeOwnership?", CASE WHEN "+validOwner+" THEN 1 ELSE 0 END AS has_owner":"";
  const replyFilter=messagesOnly?(messagesEnabled?' AND '+validOwner:' AND 0'):'';
  if(!Number.isSafeInteger(page)||page<0||page>10000)return output(400,'invalid_page');
  if(placement!==undefined&&!['inbox','follow_up','archive','trash'].includes(placement)&&
    !WORK_MANAGEMENT_FOLDER_ID.test(placement))
   return output(400,'invalid_folder');
  if(selection&&placement===undefined)return output(400,'invalid_folder');
  const organizationJoin=placement===undefined?'':' LEFT JOIN jill_work_contact_archive a '+
   'ON a.shop=t.shop AND a.submission_id=t.ticket_id';
  const organizationFilter=placement===undefined?'':" AND (CASE WHEN a.is_trashed=1 THEN 'trash' "+
   "WHEN a.is_removed=1 THEN 'archive' ELSE COALESCE(a.custom_folder_id,a.folder,'inbox') END)=?";
  const activity=(summary||messagesOnly)&&messagesEnabled?
   "MAX(updated_at_ms, COALESCE((SELECT created_at_ms FROM jill_work_contact_messages m "+
   "WHERE m.shop=t.shop AND m.ticket_id=t.ticket_id ORDER BY sequence DESC LIMIT 1),0), "+
   "COALESCE((SELECT created_at_ms FROM jill_work_contact_customer_replies r "+
   "WHERE r.shop=t.shop AND r.ticket_id=t.ticket_id ORDER BY reply_sequence DESC LIMIT 1),0))":
   "updated_at_ms";
  const query=await db.prepare(
   'SELECT t.ticket_id,t.state,t.revision,t.created_at_ms,'+
   (placement===undefined?activity:'t.updated_at_ms')+' AS updated_at_ms,'+
   "json_extract(contact_json,'$.reason') AS reason"+ownership+
   (placement===undefined?'':',COUNT(*) OVER () AS matching_total')+
   (selection?',COALESCE(a.management_revision,0) AS management_revision':'')+
   ' FROM jill_work_contact_tickets t'+organizationJoin+' WHERE t.shop=?'+replyFilter+organizationFilter+
   ' ORDER BY '+(summary?"CASE state WHEN 'received' THEN 0 WHEN 'reviewing' THEN 1 WHEN 'waiting_customer' THEN 2 ELSE 3 END, ":'')+
   'updated_at_ms DESC, ticket_id LIMIT '+(selection?WORK_CONTACT_SELECTION_LIMIT:'51')+
   (page&&!selection?' OFFSET ?':'')
  ).bind(SHOP,...(placement===undefined?[]:[placement]),...(page&&!selection?[page*50]:[])).all();
  if(selection){
   if(query?.success!==true||!Array.isArray(query.results))return output(503,'source_unavailable');
   const total=query.results[0]?.matching_total??0;
   if(!Number.isSafeInteger(total)||total<0)return output(503,'source_unavailable');
   if(total>WORK_CONTACT_SELECTION_LIMIT)return output(409,'selection_limit',{placement,matching_total:total});
   if(total!==query.results.length||query.results.some(row=>
     !Number.isSafeInteger(row.management_revision)||row.management_revision<0))
    return output(503,'source_unavailable');
   const records=[];
   for(let i=0;i<total;i+=50){
    const batch=query.results.slice(i,i+50);
    records.push(...projectVerifiedWorkContactInbox(batch).records.map((row,index)=>({
     ticket_id:row.ticket_id,status:row.status,revision:row.revision,
     management_revision:batch[index].management_revision,
    })));
   }
   return output(200,'selection_ready',{placement,matching_total:total,selection:records});
  }
  const verified=projectVerifiedWorkContactInbox(query?.results,{includeOwnership,messagesEnabled});
  if(placement!==undefined){
   const total=query.results[0]?.matching_total??(page===0?0:null);
   if(total!==null&&(!Number.isSafeInteger(total)||total<verified.records.length))
    return output(503,'source_unavailable');
   return output(200,'ready',{...verified,page,placement,matching_total:total});
  }
  const counts=summary?await db.prepare(
   "SELECT COUNT(CASE WHEN state<>'resolved' THEN 1 END) AS active, "+
   "COUNT(CASE WHEN state='received' THEN 1 END) AS received, "+
   "COUNT(CASE WHEN state='reviewing' THEN 1 END) AS reviewing "+
   "FROM jill_work_contact_tickets WHERE shop=?"
  ).bind(SHOP).first():null;
  if(summary&&(!counts||!['active','received','reviewing'].every(key=>
    Number.isSafeInteger(counts[key])&&counts[key]>=0)||counts.received+counts.reviewing>counts.active))
    return output(503,'source_unavailable');
  return output(200,'ready',includeOwnership?{...verified,page,...(summary?{counts}:{})}:verified);
 }catch{return output(503,'source_unavailable');}
}
