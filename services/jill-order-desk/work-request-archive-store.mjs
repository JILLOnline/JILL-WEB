// WORK-only D1 soft archive. Canonical Google intake is NEVER modified.
// Feature gate and remote migration remain OFF until separately approved.
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {projectWorkMerchantInbox} from './merchant-inbox-read.mjs';
import {WORK_MANAGEMENT_FOLDER_ID as FOLDER} from './work-management-folder-contract.mjs';
const SHOP='jill-work.myshopify.com';
const ID=/^[A-Za-z0-9._:-]{8,128}$/;
const MESSAGE_ID=/^[A-Za-z0-9._:-]{8,128}:(?:[1-9][0-9]?|100)$/;
const CONTACT_MESSAGE_ID=/^[A-Za-z0-9._:-]{8,128}:(?:jill|customer):(?:[1-9]|[1-4][0-9]|50)$/;
const FOLDER_OPERATION=/^jill:work:folder:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const ACTIONS=['remove','restore','trash','restore_trash','move_follow_up','move_inbox'];
const OP=/^jill:work:(?:archive|thread-archive|contact-archive|message-archive|contact-message-archive):(?:remove|restore|trash|restore_trash|move_follow_up|move_inbox|move_folder):[0-9a-f]{8}-[0-9a-f-]{27,36}$/;
const REQUEST_SCOPE=Object.freeze({table:'jill_work_request_archive',operation:'archive'});
const CONVERSATION_SCOPE=Object.freeze({table:'jill_work_conversation_archive',operation:'thread-archive'});
const CONTACT_SCOPE=Object.freeze({table:'jill_work_contact_archive',operation:'contact-archive'});
const MESSAGE_SCOPE=Object.freeze({table:'jill_work_message_archive',operation:'message-archive'});
const CONTACT_MESSAGE_SCOPE=Object.freeze({table:'jill_work_contact_message_archive',operation:'contact-message-archive'});
const identityFor=scope=>scope===CONTACT_MESSAGE_SCOPE?CONTACT_MESSAGE_ID:scope===MESSAGE_SCOPE?MESSAGE_ID:ID;
const messageParentOf=(id,scope)=>id.split(':').slice(0,scope===CONTACT_MESSAGE_SCOPE?-2:-1).join(':');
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
/** @param {{db?:any,conversation?:boolean,contact?:boolean,message?:boolean,contactMessage?:boolean,submissionIds?:string[]}} [options] */
export async function readWorkRequestManagementState({db,conversation=false,contact=false,message=false,contactMessage=false,submissionIds}={}){
  if(typeof db?.prepare!=='function')throw Error('archive_database_unavailable');
  const archiveScope=contactMessage?CONTACT_MESSAGE_SCOPE:message?MESSAGE_SCOPE:
    contact?CONTACT_SCOPE:conversation?CONVERSATION_SCOPE:REQUEST_SCOPE;
  const identity=identityFor(archiveScope);
  if(submissionIds&&(!Array.isArray(submissionIds)||submissionIds.length>50||
    submissionIds.some(id=>typeof id!=='string'||!identity.test(id))))throw Error('invalid_archive_scope');
  if(submissionIds?.length===0)return [];
  const {table}=archiveScope;
  const scope=submissionIds?' AND submission_id IN ('+submissionIds.map(()=>'?').join(',')+')':'';
  const result=await db.prepare('SELECT submission_id,is_removed,is_trashed,management_revision,'+
    (contact?'COALESCE(custom_folder_id,folder) AS folder ':'folder ')+
    'FROM '+table+' WHERE shop=?'+scope+' LIMIT 51').bind(SHOP,...(submissionIds??[])).all();
  if(!result?.success||!Array.isArray(result.results)||result.results.length>50||
     result.results.some(row=>!identity.test(row?.submission_id||'')||
       ![0,1].includes(row?.is_removed)||
       ![0,1].includes(row?.is_trashed)||
       (!['inbox','follow_up'].includes(row?.folder)&&!([REQUEST_SCOPE.table,CONTACT_SCOPE.table].includes(table)&&FOLDER.test(row?.folder)))||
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
    const folders=submissionIds===undefined?await readWorkRequestFolders(db):undefined;
    return respond(200,'archive_ready',{enabled:true,
      removed_ids:states.filter(row=>row.is_removed).map(row=>row.submission_id),
      states,folders});
  }catch{return respond(503,'archive_unavailable');}
}
export async function readWorkRequestFolders(db){
  const result=await db.prepare('SELECT folder_id,name,revision FROM jill_work_request_folders '+
    'WHERE shop=? ORDER BY name COLLATE NOCASE,folder_id LIMIT 101').bind(SHOP).all();
  if(!result?.success||!Array.isArray(result.results)||result.results.length>100)
    throw Error('unverified_request_folders');
  return result.results;
}
/** @param {{request:Request,enabled:boolean,authenticate:any,db:any}} options */
export async function handleWorkRequestFolderWrite({request,enabled,authenticate,db}){
  if(request.method!=='POST')return respond(405,'method_not_allowed');
  if(!enabled)return respond(503,'archive_not_enabled');
  if(request.headers.get('origin')!==new URL(request.url).origin)
    return respond(403,'invalid_origin');
  let grant;
  try{grant=await authorize({request,authenticate,db,action:'requests.write'});}
  catch{return respond(403,'access_denied');}
  let input;
  try{
    const reader=request.body?.getReader();
    if(!reader||!/^application\/json(?:;|$)/.test(request.headers.get('content-type')??''))
      return respond(400,'invalid_folder_command');
    const decoder=new TextDecoder();
    let length=0,body='';
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        length+=value.byteLength;
        if(length>1024){await reader.cancel();return respond(400,'invalid_folder_command');}
        body+=decoder.decode(value,{stream:true});
      }
    }finally{reader.releaseLock();}
    input=JSON.parse(body+decoder.decode());
    if(!input||Object.keys(input).length!==4||
      typeof input.folder_id!=='string'||!FOLDER.test(input.folder_id)||
      typeof input.operation_id!=='string'||!FOLDER_OPERATION.test(input.operation_id)||
      !Number.isSafeInteger(input.expected_revision)||input.expected_revision<0||
      typeof input.name!=='string')return respond(400,'invalid_folder_command');
    input.name=input.name.trim().replace(/\s+/g,' ');
    if(!input.name||input.name.length>60||/[\x00-\x1f\x7f]/.test(input.name)||
      ['inbox','follow up','archive','trash','all requests'].includes(input.name.toLowerCase()))
      return respond(400,'invalid_folder_name');
  }catch{return respond(400,'invalid_folder_command');}
  const {folder_id,operation_id,expected_revision,name}=input;
  const actor=String(grant.staffId);
  const revision=expected_revision+1;
  const findReceipt=()=>db.prepare('SELECT folder_id,name,revision,actor_staff_id '+
    'FROM jill_work_request_folder_receipts WHERE shop=? AND operation_id=?').bind(SHOP,operation_id).first();
  const receiptResponse=(row)=>row.folder_id===folder_id&&row.name===name&&row.revision===revision&&
    row.actor_staff_id===actor?respond(200,'folder_saved'):respond(409,'operation_conflict');
  try{
    const existing=await findReceipt();
    if(existing)return receiptResponse(existing);
    const duplicate=await db.prepare('SELECT 1 AS present FROM jill_work_request_folders '+
      'WHERE shop=? AND folder_id<>? AND name=? COLLATE NOCASE').bind(SHOP,folder_id,name).first();
    if(duplicate)return respond(409,'folder_name_in_use');
    const write=expected_revision===0
      ?db.prepare('INSERT INTO jill_work_request_folders (shop,folder_id,name,revision,last_operation_id) '+
        'SELECT ?,?,?,1,? WHERE (SELECT COUNT(*) FROM jill_work_request_folders WHERE shop=?)<100 '+
        'ON CONFLICT DO NOTHING').bind(SHOP,folder_id,name,operation_id,SHOP)
      :db.prepare('UPDATE OR IGNORE jill_work_request_folders SET name=?,revision=?,last_operation_id=? '+
        'WHERE shop=? AND folder_id=? AND revision=?').bind(name,revision,operation_id,SHOP,folder_id,expected_revision);
    const audit=db.prepare('INSERT INTO jill_work_request_folder_receipts '+
      '(shop,operation_id,folder_id,name,revision,actor_staff_id) '+
      'SELECT shop,?,folder_id,name,revision,? FROM jill_work_request_folders '+
      'WHERE shop=? AND folder_id=? AND revision=? AND last_operation_id=?')
      .bind(operation_id,actor,SHOP,folder_id,revision,operation_id);
    await db.batch([write,audit]);
    const saved=await findReceipt();
    return saved?receiptResponse(saved):respond(409,'folder_conflict');
  }catch{return respond(503,'folder_unconfirmed');}
}
function validateOperation(v,scope){
  const custom=(scope===REQUEST_SCOPE||scope===CONTACT_SCOPE)&&v?.action==='move_folder';
  if(!v||typeof v!=='object'||Array.isArray(v)||
     Object.keys(v).some(k=>!['submission_id','source_revision','management_revision',
       'operation_id','action',...(custom?['folder_destination']:[])].includes(k))||
     Object.keys(v).length!==(custom?6:5)||
     (custom&&!FOLDER.test(v.folder_destination||''))||
     typeof v.submission_id!=='string'||!identityFor(scope).test(v.submission_id)||
     !Number.isSafeInteger(Number(v.source_revision))||Number(v.source_revision)<1||
     Number(v.source_revision)>100||
     !Number.isSafeInteger(Number(v.management_revision))||
     Number(v.management_revision)<0||Number(v.management_revision)>1000000||
     (!custom&&!(scope===CONVERSATION_SCOPE?['remove','restore']:ACTIONS).includes(v.action))||!OP.test(v.operation_id||'')||
     !v.operation_id.startsWith('jill:work:'+scope.operation+':'+v.action+':'))
    throw Error('invalid_body');
  return {...v,source_revision:Number(v.source_revision),
    management_revision:Number(v.management_revision)};
}
async function parseBody(request,scope){
  const type=request.headers.get('content-type')?.split(';')[0];
  const size=request.headers.get('content-length');
  const limit=scope===CONTACT_SCOPE?98304:24576;
  const batchLimit=50;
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
  const action=scope===CONTACT_SCOPE
    ?"CASE WHEN folder_destination IS NOT NULL THEN 'move_folder' ELSE COALESCE(organization_action,action) END"
    :'COALESCE(organization_action,action)';
  return db.prepare('SELECT submission_id,'+action+' AS action,source_revision,'+
    'expected_management_revision,committed_management_revision,actor_staff_id'+
    (scope===REQUEST_SCOPE||scope===CONTACT_SCOPE?',folder_destination':'')+' FROM '+
    scope.table+'_operations WHERE shop=? AND operation_id=?')
    .bind(SHOP,id).first();
}
async function current(db,id,scope){
  return db.prepare('SELECT is_removed,is_trashed,management_revision,last_operation_id,'+
    (scope===CONTACT_SCOPE?'COALESCE(custom_folder_id,folder) AS folder':'folder')+' FROM '+
    scope.table+' WHERE shop=? AND submission_id=?')
    .bind(SHOP,id).first();
}
function same(rec,input) {
  return rec?.submission_id===input.submission_id&&rec?.action===input.action&&
    rec?.source_revision===input.source_revision&&
    rec?.expected_management_revision===input.management_revision&&
    (rec?.folder_destination??null)===(input.folder_destination??null);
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
    input.action==='move_inbox'?'inbox':input.folder_destination??null;
  const outcome=(previous?.management_revision??0)!==input.management_revision?'stale':
    (previous?.is_trashed===1)!==(input.action==='restore_trash')?'ineligible':null;
  if(outcome)return {submission_id:input.submission_id,operation_id:input.operation_id,
    outcome,current_state:previous};
  if(input.folder_destination&&!(await db.prepare(
    'SELECT 1 AS present FROM jill_work_request_folders WHERE shop=? AND folder_id=?'
  ).bind(SHOP,input.folder_destination).first()))
    return {submission_id:input.submission_id,operation_id:input.operation_id,outcome:'ineligible'};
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
  const contactCondition=scope===CONTACT_SCOPE||scope===CONTACT_MESSAGE_SCOPE
    ?'EXISTS (SELECT 1 FROM jill_work_contact_tickets WHERE shop=? AND ticket_id=? AND revision=?'+
      (scope===CONTACT_MESSAGE_SCOPE?' AND owner_customer_gid IS NOT NULL':'')+')'
    :null;
  const ticketId=scope===CONTACT_MESSAGE_SCOPE?messageParentOf(input.submission_id,scope):input.submission_id;
  const sourceBindings=contactCondition?[SHOP,ticketId,input.source_revision]:[];
  const contactPlacement=scope===CONTACT_SCOPE;
  const customContactFolder=contactPlacement&&FOLDER.test(folder)?folder:null;
  const storedFolder=customContactFolder?'inbox':folder;
  const contactPlacementBindings=contactPlacement?[customContactFolder]:[];
  const q1=input.management_revision===0
    ?db.prepare('INSERT INTO '+scope.table+' '+
    '(shop,submission_id,is_removed,revision,management_revision,last_operation_id,'+
    'updated_by_staff_id,updated_at_ms,is_trashed,folder'+(contactPlacement?',custom_folder_id':'')+') '+
    (contactCondition?'SELECT ?,?,?,?,?,?,?,?,?,?'+(contactPlacement?',?':'')+' WHERE '+contactCondition+' ':'VALUES (?,?,?,?,?,?,?,?,?,?) ')+
    'ON CONFLICT(shop,submission_id) DO NOTHING').bind(
      SHOP,input.submission_id,desired,input.source_revision,committed,
      input.operation_id,String(grant.staffId),at,trashed,storedFolder,...contactPlacementBindings,...sourceBindings)
    :db.prepare('UPDATE '+scope.table+' SET is_removed=?,revision=?,'+
      'management_revision=?,last_operation_id=?,updated_by_staff_id=?,updated_at_ms=?,is_trashed=?,folder=?'+
      (contactPlacement?',custom_folder_id=? ':' ')+
      'WHERE shop=? AND submission_id=? AND management_revision=?'+
      (contactCondition?' AND '+contactCondition:'')).bind(
      desired,input.source_revision,committed,input.operation_id,String(grant.staffId),at,trashed,storedFolder,
      ...contactPlacementBindings,
      SHOP,input.submission_id,input.management_revision,...sourceBindings);
  const folderReceipt=scope===REQUEST_SCOPE||scope===CONTACT_SCOPE;
  const q2=db.prepare('INSERT INTO '+scope.table+'_operations '+
    '(shop,operation_id,submission_id,action,source_revision,'+
    'expected_management_revision,committed_management_revision,'+
    'actor_staff_id,committed_at_ms,organization_action'+(folderReceipt?',folder_destination':'')+') '+
    'SELECT ?,?,?,?,?,?,?,?,?,?'+(folderReceipt?',?':'')+' FROM '+scope.table+' '+
    'WHERE shop=? AND submission_id=? AND last_operation_id=? '+
    'AND management_revision=?').bind(
      SHOP,input.operation_id,input.submission_id,organizationAction
        ?(desired||trashed?'remove':'restore'):input.action,
      input.source_revision,input.management_revision,committed,
      String(grant.staffId),at,organizationAction&&!(contactPlacement&&input.folder_destination)?input.action:null,
      ...(folderReceipt?[input.folder_destination??null]:[]),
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
 * contactMessage?:boolean,messageParent?:string,readMessageSources?:()=>Promise<Map<string,number>>}} [options] */
export async function handleWorkArchiveWrite({request,enabled=false,
  authenticate,db,readFreshList,now=Date.now,conversation=false,contact=false,
  messageParent,readMessageSources,contactMessage=false}={}){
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
  const scope=readMessageSources?(contactMessage?CONTACT_MESSAGE_SCOPE:MESSAGE_SCOPE):
    contact?CONTACT_SCOPE:conversation?CONVERSATION_SCOPE:REQUEST_SCOPE;
  try{
    inputs=await parseBody(request,scope);
    if(readMessageSources&&(!ID.test(messageParent??'')||
      inputs.some(row=>messageParentOf(row.submission_id,scope)!==messageParent)))
      throw Error('invalid_message_scope');
  }
  catch{return respond(400,'invalid_archive_command');}
  let sourcePromise;
  const readSources=()=>sourcePromise??=(async()=>{
    try{
      if(readMessageSources)return await readMessageSources();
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
