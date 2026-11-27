// WORK-only D1 soft archive. Canonical Google intake is NEVER modified.
// Feature gate and remote migration remain OFF until separately approved.
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {projectWorkMerchantInbox} from './merchant-inbox-read.mjs';
import {WORK_CONTACT_SELECTION_LIMIT} from './work-contact-ticket-inbox.mjs';
const SHOP='jill-work.myshopify.com';
const ID=/^[A-Za-z0-9._:-]{8,128}$/;
const MESSAGE_ID=/^[A-Za-z0-9._:-]{8,128}:(?:[1-9][0-9]?|100)$/;
const ACTIONS=['remove','restore','trash','restore_trash','move_follow_up','move_inbox'];
const OP=/^jill:work:(?:archive|thread-archive|contact-archive|message-archive):(?:remove|restore|trash|restore_trash|move_follow_up|move_inbox):[0-9a-f]{8}-[0-9a-f-]{27,36}$/;
const REQUEST_SCOPE=Object.freeze({table:'jill_work_request_archive',operation:'archive'});
const CONVERSATION_SCOPE=Object.freeze({table:'jill_work_conversation_archive',operation:'thread-archive'});
const CONTACT_SCOPE=Object.freeze({table:'jill_work_contact_archive',operation:'contact-archive'});
const MESSAGE_SCOPE=Object.freeze({table:'jill_work_message_archive',operation:'message-archive'});
const HEADER={'cache-control':'private, no-store, max-age=0','x-content-type-options':'nosniff'};
const respond=(status,code,extra={})=>Response.json({ok:status===200,code,...extra},
  {status,headers:HEADER});
async function authorize({request,authenticate,db,action}){
  const {session}=await authenticate.admin(request);
  const grant=await readWorkMerchantPermission({db,session,action});
  if(grant.allowed!==true||grant.role!=='owner')
    throw Error('access_denied');
  return grant;
}
/** @param {{db?:any}} [options] */
export async function readWorkRemovedRequestIds({db}={}){
  if(typeof db?.prepare!=='function')throw Error('archive_database_unavailable');
  const result=await db.prepare('SELECT submission_id FROM jill_work_request_archive '+
    'WHERE shop=? AND is_removed=1 LIMIT 51').bind(SHOP).all();
  if(!result?.success||!Array.isArray(result.results)||result.results.length>50||
     result.results.some(row=>!ID.test(row?.submission_id||'')))
    throw Error('unverified_archive_rows');
  return result.results.map(row=>row.submission_id);
}
/** @param {{db?:any,conversation?:boolean,contact?:boolean,message?:boolean,submissionIds?:string[]}} [options] */
export async function readWorkRequestManagementState({db,conversation=false,contact=false,message=false,submissionIds}={}){
  if(typeof db?.prepare!=='function')throw Error('archive_database_unavailable');
  const identity=message?MESSAGE_ID:ID;
  if(submissionIds&&(!Array.isArray(submissionIds)||submissionIds.length>50||
    submissionIds.some(id=>typeof id!=='string'||!identity.test(id))))throw Error('invalid_archive_scope');
  if(submissionIds?.length===0)return [];
  const {table}=message?MESSAGE_SCOPE:contact?CONTACT_SCOPE:conversation?CONVERSATION_SCOPE:REQUEST_SCOPE;
  const scope=submissionIds?' AND submission_id IN ('+submissionIds.map(()=>'?').join(',')+')':'';
  const result=await db.prepare('SELECT submission_id,is_removed,is_trashed,management_revision,folder '+
    'FROM '+table+' WHERE shop=?'+scope+' LIMIT 51').bind(SHOP,...(submissionIds??[])).all();
  if(!result?.success||!Array.isArray(result.results)||result.results.length>50||
     result.results.some(row=>!identity.test(row?.submission_id||'')||
       ![0,1].includes(row?.is_removed)||
       ![0,1].includes(row?.is_trashed)||
       !['inbox','follow_up'].includes(row?.folder)||
       !Number.isSafeInteger(row?.management_revision)||row.management_revision<1))
    throw Error('unverified_archive_rows');
  return result.results.map(row=>Object.freeze({
    submission_id:row.submission_id,is_removed:row.is_removed===1,
    is_trashed:row.is_trashed===1,
    folder:row.folder,
    management_revision:row.management_revision,
  }));
}
/** @param {{request?:Request,enabled?:boolean,
 * authenticate?:{admin:(request:Request)=>Promise<{session:any}>},
 * db?:any,submissionIds?:string[]}} [options] */
export async function handleWorkArchiveRead({request,enabled=false,
  authenticate,db,submissionIds}={}){
  if(request?.method!=='GET')return respond(405,'method_not_allowed');
  if(enabled!==true)return respond(200,'archive_not_enabled',
    {enabled:false,removed_ids:[]});
  if(typeof authenticate?.admin!=='function'||typeof db?.prepare!=='function')
    return respond(503,'archive_unavailable');
  try{
    await authorize({request,authenticate,db,action:'requests.read'});
    const url=new URL(request.url);
    const ids=submissionIds??(url.searchParams.get('scope')==='page'
      ?url.searchParams.getAll('id'):undefined);
    const states=await readWorkRequestManagementState({db,submissionIds:ids});
    return respond(200,'archive_ready',{enabled:true,
      removed_ids:states.filter(row=>row.is_removed).map(row=>row.submission_id),
      states});
  }catch{return respond(503,'archive_unavailable');}
}
function validateOperation(v,scope){
  if(!v||typeof v!=='object'||Array.isArray(v)||
     Object.keys(v).some(k=>!['submission_id','source_revision','management_revision',
       'operation_id','action'].includes(k))||Object.keys(v).length!==5||
     typeof v.submission_id!=='string'||!(scope===MESSAGE_SCOPE?MESSAGE_ID:ID).test(v.submission_id)||
     !Number.isSafeInteger(Number(v.source_revision))||Number(v.source_revision)<1||
     Number(v.source_revision)>100||
     !Number.isSafeInteger(Number(v.management_revision))||
     Number(v.management_revision)<0||Number(v.management_revision)>1000000||
     !(scope===CONVERSATION_SCOPE?['remove','restore']:ACTIONS).includes(v.action)||!OP.test(v.operation_id||'')||
     !v.operation_id.startsWith('jill:work:'+scope.operation+':'+v.action+':'))
    throw Error('invalid_body');
  return {...v,source_revision:Number(v.source_revision),
    management_revision:Number(v.management_revision)};
}
async function parseBody(request,scope){
  const type=request.headers.get('content-type')?.split(';')[0];
  const size=request.headers.get('content-length');
  const limit=scope===CONTACT_SCOPE?98304:24576;
  const batchLimit=scope===CONTACT_SCOPE?WORK_CONTACT_SELECTION_LIMIT:50;
  if(size!==null&&(!/^[0-9]{1,5}$/.test(size)||Number(size)>limit))
    throw Error('invalid_body');
  const text=await request.text();
  if(text.length>limit)throw Error('invalid_body');
  if(type==='application/json'){
    const body=JSON.parse(text);
    if(!body||Object.keys(body).length!==1||!Array.isArray(body.operations)||
       body.operations.length<1||body.operations.length>batchLimit)
      throw Error('invalid_body');
    const operations=body.operations.map(input=>validateOperation(input,scope));
    if(new Set(operations.map(x=>x.submission_id)).size!==operations.length||
       new Set(operations.map(x=>x.operation_id)).size!==operations.length)
      throw Error('invalid_body');
    return operations;
  }
  if(type!=='application/x-www-form-urlencoded')throw Error('invalid_body');
  const pairs=new URLSearchParams(text),v={};
  for(const [k,x] of pairs){
    if(!['submission_id','source_revision','management_revision','operation_id','action'].includes(k)||
       Object.hasOwn(v,k))throw Error('invalid_body');
    v[k]=x;
  }
  return [validateOperation(v,scope)];
}
async function receipt(db,id,scope){
  return db.prepare('SELECT submission_id,COALESCE(organization_action,action) AS action,source_revision,'+
    'expected_management_revision,committed_management_revision,actor_staff_id FROM '+
    scope.table+'_operations WHERE shop=? AND operation_id=?')
    .bind(SHOP,id).first();
}
async function current(db,id,scope){
  return db.prepare('SELECT is_removed,is_trashed,management_revision,last_operation_id,folder FROM '+
    scope.table+' WHERE shop=? AND submission_id=?')
    .bind(SHOP,id).first();
}
function same(rec,input) {
  return rec?.submission_id===input.submission_id&&rec?.action===input.action&&
    rec?.source_revision===input.source_revision&&
    rec?.expected_management_revision===input.management_revision;
}
async function executeOne({db,input,grant,now,readSources,scope}){
  const prior=await receipt(db,input.operation_id,scope);
  if(prior){
    const state=await current(db,input.submission_id,scope);
    return same(prior,input)&&prior.actor_staff_id===String(grant.staffId)
      ?{submission_id:input.submission_id,operation_id:input.operation_id,
        outcome:'already_committed',receipt:prior,current_state:state}
      :{submission_id:input.submission_id,operation_id:input.operation_id,
        outcome:'operation_conflict'};
  }
  const sources=await readSources();
  if(!sources||sources.get(input.submission_id)!==input.source_revision)
    return {submission_id:input.submission_id,operation_id:input.operation_id,
      outcome:sources?'source_changed':'source_unavailable'};
  await grant.recheck();
  const previous=await current(db,input.submission_id,scope);
  const destination=input.action==='move_follow_up'?'follow_up':
    input.action==='move_inbox'?'inbox':null;
  const outcome=(previous?.management_revision??0)!==input.management_revision?'stale':
    (previous?.is_trashed===1)!==(input.action==='restore_trash')?'ineligible':null;
  if(outcome)return {submission_id:input.submission_id,operation_id:input.operation_id,
    outcome,current_state:previous};
  const trashAction=input.action==='trash'||input.action==='restore_trash';
  const organizationAction=trashAction||destination!==null;
  const desired=organizationAction?(previous?.is_removed??0):Number(input.action==='remove');
  const folder=destination??previous?.folder??'inbox';
  const trashed=Number(input.action==='trash');
  const at=now();
  if(!Number.isSafeInteger(at)||at<1600000000000)
    return {submission_id:input.submission_id,operation_id:input.operation_id,
      outcome:'unconfirmed'};
  const committed=input.management_revision+1;
  const contactCondition=scope===CONTACT_SCOPE
    ?'EXISTS (SELECT 1 FROM jill_work_contact_tickets WHERE shop=? AND ticket_id=? AND revision=?)'
    :null;
  const sourceBindings=contactCondition?[SHOP,input.submission_id,input.source_revision]:[];
  const q1=input.management_revision===0
    ?db.prepare('INSERT INTO '+scope.table+' '+
    '(shop,submission_id,is_removed,revision,management_revision,last_operation_id,'+
    'updated_by_staff_id,updated_at_ms,is_trashed,folder) '+
    (contactCondition?'SELECT ?,?,?,?,?,?,?,?,?,? WHERE '+contactCondition+' ':'VALUES (?,?,?,?,?,?,?,?,?,?) ')+
    'ON CONFLICT(shop,submission_id) DO NOTHING').bind(
      SHOP,input.submission_id,desired,input.source_revision,committed,
      input.operation_id,String(grant.staffId),at,trashed,folder,...sourceBindings)
    :db.prepare('UPDATE '+scope.table+' SET is_removed=?,revision=?,'+
      'management_revision=?,last_operation_id=?,updated_by_staff_id=?,updated_at_ms=?,is_trashed=?,folder=? '+
      'WHERE shop=? AND submission_id=? AND management_revision=?'+
      (contactCondition?' AND '+contactCondition:'')).bind(
      desired,input.source_revision,committed,input.operation_id,String(grant.staffId),at,trashed,folder,
      SHOP,input.submission_id,input.management_revision,...sourceBindings);
  const q2=db.prepare('INSERT INTO '+scope.table+'_operations '+
    '(shop,operation_id,submission_id,action,source_revision,'+
    'expected_management_revision,committed_management_revision,'+
    'actor_staff_id,committed_at_ms,organization_action) '+
    'SELECT ?,?,?,?,?,?,?,?,?,? FROM '+scope.table+' '+
    'WHERE shop=? AND submission_id=? AND last_operation_id=? '+
    'AND management_revision=?').bind(
      SHOP,input.operation_id,input.submission_id,organizationAction
        ?(desired||trashed?'remove':'restore'):input.action,
      input.source_revision,input.management_revision,committed,
      String(grant.staffId),at,organizationAction?input.action:null,
      SHOP,input.submission_id,input.operation_id,committed);
  await db.batch([q1,q2]);
  const [saved,state]=await Promise.all([
    receipt(db,input.operation_id,scope),current(db,input.submission_id,scope)]);
  if(same(saved,input)&&saved.committed_management_revision===committed)
    return {submission_id:input.submission_id,operation_id:input.operation_id,
      outcome:'committed',receipt:saved,current_state:state};
  if((state?.management_revision??0)!==input.management_revision)
    return {submission_id:input.submission_id,operation_id:input.operation_id,
      outcome:'stale',current_state:state};
  if(contactCondition&&!(await db.prepare('SELECT 1 AS present WHERE '+contactCondition)
    .bind(...sourceBindings).first()))
    return {submission_id:input.submission_id,operation_id:input.operation_id,
      outcome:'source_changed'};
  return {submission_id:input.submission_id,operation_id:input.operation_id,
    outcome:'unconfirmed'};
}
/** @param {{request?:Request,enabled?:boolean,
 * authenticate?:{admin:(request:Request)=>Promise<{session:any}>},
 * db?:any,readFreshList?:()=>Promise<any>,
 * now?:()=>number,conversation?:boolean,contact?:boolean,
 * messageParent?:string,readMessageSources?:()=>Promise<Map<string,number>>}} [options] */
export async function handleWorkArchiveWrite({request,enabled=false,
  authenticate,db,readFreshList,now=Date.now,conversation=false,contact=false,
  messageParent,readMessageSources}={}){
  if(request?.method!=='POST')return respond(405,'method_not_allowed');
  if(enabled!==true)return respond(503,'archive_not_enabled');
  if(typeof authenticate?.admin!=='function'||
     typeof db?.batch!=='function'||typeof db?.prepare!=='function'||
     (!contact&&typeof readFreshList!=='function'&&typeof readMessageSources!=='function'))
    return respond(503,'archive_unavailable');
  let grant;
  try{grant=await authorize({request,authenticate,db,action:'requests.write'});}
  catch{return respond(403,'access_denied');}
  if(request.headers.get('origin')!==new URL(request.url).origin)
    return respond(403,'invalid_origin');
  let inputs;
  const scope=readMessageSources?MESSAGE_SCOPE:contact?CONTACT_SCOPE:conversation?CONVERSATION_SCOPE:REQUEST_SCOPE;
  try{
    inputs=await parseBody(request,scope);
    if(scope===MESSAGE_SCOPE&&(!ID.test(messageParent??'')||
      inputs.some(row=>row.submission_id.slice(0,row.submission_id.lastIndexOf(':'))!==messageParent)))
      throw Error('invalid_message_scope');
  }
  catch{return respond(400,'invalid_archive_command');}
  let sourcePromise;
  const readSources=()=>sourcePromise??=(async()=>{
    try{
      if(scope===MESSAGE_SCOPE)return await readMessageSources();
      if(contact){
        const ids=inputs.map(row=>row.submission_id);
        const revisions=new Map();
        for(let i=0;i<ids.length;i+=50){
          const chunk=ids.slice(i,i+50);
          const rows=await db.prepare('SELECT ticket_id,revision FROM jill_work_contact_tickets WHERE shop=? AND ticket_id IN ('+
            chunk.map(()=>'?').join(',')+')').bind(SHOP,...chunk).all();
          if(rows?.success!==true||!Array.isArray(rows.results))return null;
          for(const row of rows.results)revisions.set(row.ticket_id,row.revision);
        }
        return revisions;
      }
      const verified=projectWorkMerchantInbox(await readFreshList());
      return new Map(verified.records.map(row=>[row.submission_id,row.revision]));
    }catch{return null;}
  })();
  const actor={...grant,recheck:async()=>{
    const fresh=await authorize({request,authenticate,db,action:'requests.write'});
    if(fresh.staffId!==grant.staffId)throw Error('access_denied');
  }};
  const results=[];
  for(const input of inputs){
    try{results.push(await executeOne({db,input,grant:actor,now,readSources,scope}));}
    catch{
      // D1 may have committed. Preserve the operation ID for exact readback.
      results.push({submission_id:input.submission_id,
        operation_id:input.operation_id,outcome:'unconfirmed'});
    }
  }
  const complete=results.every(row=>['committed','already_committed'].includes(row.outcome));
  return respond(complete?200:207,complete?'archive_updated':'archive_partial',
    {results,committed_count:results.filter(row=>
      ['committed','already_committed'].includes(row.outcome)).length,
    total_count:results.length});
}
