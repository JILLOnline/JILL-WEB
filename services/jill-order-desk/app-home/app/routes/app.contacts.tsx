// JILL HQ WORK Contact Us inbox. Owner access is checked before ticket reads.
import {useEffect,useRef,useState} from "react";
import {Link,useFetcher,useLoaderData,useSearchParams,type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {authenticateWorkAdminOnce}
 from "../../../work-admin-auth-once.mjs";
import {readWorkContactTicketInbox,WORK_CONTACT_SELECTION_LIMIT}
 from "../../../work-contact-ticket-inbox.mjs";
import {canChangeWorkContactStatus,handleWorkContactStatusChange} from "../../../work-contact-status-change.mjs";
import {handleWorkArchiveWrite,handleWorkRequestFolderWrite,readWorkRequestFolders,readWorkRequestManagementState}
 from "../../../work-request-archive-store.mjs";
import {WORK_MANAGEMENT_FOLDER_ID} from "../../../work-management-folder-contract.mjs";
import {WorkManagementFolders,type WorkManagementFolder} from "../components/WorkManagementFolders";
import {useWorkManagementBatch} from "../components/useWorkManagementBatch";
import "../visuals/styles/screens/hq-request-management.css";

type ContactRow={
 kind:"contact";ticket_id:string;reason:string;status:string;
 revision:number;created_at_ms:number;updated_at_ms:number;
 customer_reply_enabled:false;customer_owner_verified:false;
};
type Data={state:string;code:string;kind:"contact";
 records?:ContactRow[];has_more?:boolean;messagingEnabled?:boolean;status_enabled?:boolean;
 organization?:{submission_id:string;folder:string;is_removed:boolean;is_trashed:boolean;management_revision:number}[];
 organizationUnavailable?:boolean;page?:number;placement?:Placement;matching_total?:number|null;
 folders?:WorkManagementFolder[]};
type StatusCommand={ticket_id:string;operation_id:string;expected_revision:number;
 expected_status:string;next_status:string};
type StatusResult={results?:{ok:boolean;code:string;ticket_id:string;operation_id:string}[]};
const placements=[
 ["inbox","Inbox"],["follow_up","Follow up"],["archive","Archive"],["trash","Trash"],
] as const;
type Placement=typeof placements[number][0]|`folder:${string}`;
type OrganizationAction="remove"|"restore"|"trash"|"restore_trash"|"move_inbox"|"move_follow_up"|"move_folder";
type OrganizationCommand={submission_id:string;source_revision:number;management_revision:number;
 operation_id:string;action:OrganizationAction;folder_destination?:string};
type OrganizationResult={results?:{operation_id:string;submission_id:string;outcome:string}[]};
type SelectionRow=Pick<ContactRow,"ticket_id"|"revision"|"status">&{management_revision:number};
type SelectionResult={code:string;placement?:Placement;selection?:SelectionRow[]};
function organizationEnabled(env:{JILL_WORK_HOST_STAGE?:string;JILL_WORK_CONTACT_INBOX_ENABLED?:string;
 JILL_WORK_HQ_CONTACT_ORGANIZATION_ENABLED?:string}){
 return env.JILL_WORK_HOST_STAGE==="canary"&&env.JILL_WORK_CONTACT_INBOX_ENABLED==="true"&&
  env.JILL_WORK_HQ_CONTACT_ORGANIZATION_ENABLED==="true";
}

export async function loader({request,context}:LoaderFunctionArgs){
 const env=context.cloudflare.env;
 const params=new URL(request.url).searchParams;
 const placement=params.get("folder")??"inbox";
 const page=Number(params.get("page")??"0");
 const selection=params.get("selection")==="matching";
 const response=await readWorkContactTicketInbox({
  request,enabled:env.JILL_WORK_CONTACT_INBOX_ENABLED==="true",
  placement:organizationEnabled(env)?placement:undefined,
  page:organizationEnabled(env)?page:0,
  selection,
  db:env.JILL_ORDER_DESK_WORK_DB,
  authenticate:{admin:()=>authenticateWorkAdminOnce({
   scope:context.cloudflare,
   authenticate:()=>workShopify(env).authenticate.admin(request),
  })},
 });
 if(selection)return response;
 const model=await response.json() as Data;
 let organization:Data["organization"];
 let folders:Data["folders"];
 let organizationUnavailable=false;
 if(response.ok&&model.state==="verified"&&organizationEnabled(env)){
  try{
   [organization,folders]=await Promise.all([
    readWorkRequestManagementState({db:env.JILL_ORDER_DESK_WORK_DB,contact:true,
     submissionIds:(model.records??[]).map(row=>row.ticket_id)}),
    readWorkRequestFolders(env.JILL_ORDER_DESK_WORK_DB),
   ]);
  }catch{organizationUnavailable=true;}
 }
 return Response.json({...model,messagingEnabled:response.ok&&
  env.JILL_WORK_CONTACT_MESSAGES_ENABLED==="true",
  status_enabled:response.ok&&env.JILL_WORK_CONTACT_STATUS_ENABLED==="true",organization,folders,organizationUnavailable},
  {status:response.status,headers:response.headers});
}
export async function action({request,context}:ActionFunctionArgs){
 const env=context.cloudflare.env;
 const management=new URL(request.url).searchParams.get("management");
 if(management==="folder")
  return handleWorkRequestFolderWrite({request,enabled:organizationEnabled(env),
   db:env.JILL_ORDER_DESK_WORK_DB,authenticate:{admin:()=>authenticateWorkAdminOnce({
    scope:context.cloudflare,authenticate:()=>workShopify(env).authenticate.admin(request),
   })}});
 if(management==="organization")
  return handleWorkArchiveWrite({request,enabled:organizationEnabled(env),contact:true,
   db:env.JILL_ORDER_DESK_WORK_DB,authenticate:{admin:()=>authenticateWorkAdminOnce({
    scope:context.cloudflare,authenticate:()=>workShopify(env).authenticate.admin(request),
   })}});
 return handleWorkContactStatusChange({
  request,bulk:true,enabled:env.JILL_WORK_CONTACT_STATUS_ENABLED==="true"&&
    env.JILL_WORK_CONTACT_INBOX_ENABLED==="true",
  db:env.JILL_ORDER_DESK_WORK_DB,
  authenticate:{admin:()=>authenticateWorkAdminOnce({
   scope:context.cloudflare,
   authenticate:()=>workShopify(env).authenticate.admin(request),
  })},
 });
}
export default function WorkContactRequests(){
 const data=useLoaderData<typeof loader>() as Data;
 const ready=data.state==="verified"&&data.code==="ready";
 const canOrganize=Array.isArray(data.organization);
 const [params,setParams]=useSearchParams();
 const requestedPlacement=params.get("folder");
 const placement:Placement=data.placement??placements.find(([id])=>id===requestedPlacement)?.[0]??"inbox";
 const organizationById=new Map((data.organization??[]).map(row=>[row.submission_id,row]));
 const ticketPlacement=(id:string)=>{
  const row=organizationById.get(id);
  return row?.is_trashed?"trash":row?.is_removed?"archive":row?.folder??"inbox";
 };
 const rows=ready?(data.records??[]).filter(row=>!canOrganize||ticketPlacement(row.ticket_id)===placement):[];
 const fetcher=useFetcher<StatusResult>();
 const organizationFetcher=useFetcher<OrganizationResult>();
 const selectionFetcher=useFetcher<SelectionResult>();
 const selectionLoading=useRef<Placement|null>(null);
 const [selected,setSelected]=useState<string[]>([]);
 const [snapshot,setSnapshot]=useState<SelectionRow[]|null>(null);
 const [selectionNotice,setSelectionNotice]=useState("");
 const [organizationReceipt,setOrganizationReceipt]=useState<OrganizationResult>();
 const [target,setTarget]=useState("reviewing");
 const [receipt,setReceipt]=useState<StatusResult>();
 const active=(snapshot??rows.map(row=>({...row,
  management_revision:organizationById.get(row.ticket_id)?.management_revision??0})))
  .filter(row=>selected.includes(row.ticket_id));
 const allVisibleSelected=rows.every(row=>selected.includes(row.ticket_id));
 const clearSelection=()=>{
  selectionLoading.current=null;
  setSelected([]);
  setSnapshot(null);
  setSelectionNotice("");
 };
 useEffect(()=>{
  if(selectionFetcher.state!=="idle"||selectionLoading.current!==placement||!selectionFetcher.data)return;
  selectionLoading.current=null;
  const result=selectionFetcher.data;
  if(result.code!=="selection_ready"||result.placement!==placement||!Array.isArray(result.selection)){
   setSelectionNotice(result.code==="selection_limit"
    ?"This folder exceeds the bulk safety limit. Select a page instead."
    :"Could not verify a complete selection. Try again.");
   return;
  }
  setSnapshot(result.selection);
  setSelected(result.selection.map(row=>row.ticket_id));
  setSelectionNotice("");
 },[selectionFetcher.state,selectionFetcher.data,placement]);
 const eligible=active.filter(row=>row.revision<100&&canChangeWorkContactStatus(row.status,target));
 const statusBatch=useWorkManagementBatch<StatusCommand,NonNullable<StatusResult["results"]>[number]>({
  state:fetcher.state,data:fetcher.data,
  send:commands=>fetcher.submit(commands,{method:"POST",encType:"application/json"}),
  shouldRetry:result=>result.code==="source_unavailable",
  onFinished:results=>{
   setReceipt(results.length?{results}:{});
   const saved=new Set(results.filter(row=>row.ok).map(row=>row.ticket_id));
   setSelected(previous=>previous.filter(id=>!saved.has(id)));
  },
 });
 const organizationBatch=useWorkManagementBatch<OrganizationCommand,NonNullable<OrganizationResult["results"]>[number]>({
  state:organizationFetcher.state,data:organizationFetcher.data,
  send:operations=>organizationFetcher.submit({operations},{method:"POST",encType:"application/json",
   action:"/app/contacts?management=organization"}),
  shouldRetry:result=>["unconfirmed","source_unavailable"].includes(result.outcome),
  onFinished:results=>{
   setOrganizationReceipt(results.length?{results}:{});
   const targets=new Set(results.filter(result=>["committed","already_committed"].includes(result.outcome))
    .map(result=>result.submission_id));
   setSelected(previous=>previous.filter(id=>!targets.has(id)));
  },
 });
 const pending=statusBatch.recoverable;
 const pendingOrganization=organizationBatch.recoverable;
 const busy=statusBatch.running||organizationBatch.running||
  fetcher.state!=="idle"||organizationFetcher.state!=="idle";
 const blocked=busy||pending.length>0||pendingOrganization.length>0||selectionFetcher.state!=="idle";
 const navigateFolder=(folder:Placement,page=0)=>{
  if(folder!==placement)clearSelection();
  else if(snapshot===null)setSelected([]);
  const next=new URLSearchParams(params);
  next.set("folder",folder);
  if(page)next.set("page",String(page));else next.delete("page");
  setParams(next);
 };
 const submitOrganization=organizationBatch.start;
 const organize=(action:OrganizationAction,destination?:string)=>{
  if(blocked||!active.length)return;
  if(action==="trash"&&!window.confirm(`Move ${active.length} selected tickets to Trash? You can restore them later.`))return;
  submitOrganization(active.map(row=>({submission_id:row.ticket_id,source_revision:row.revision,
   management_revision:row.management_revision,
   operation_id:`jill:work:contact-archive:${action}:${crypto.randomUUID()}`,action,
   ...(destination?{folder_destination:destination}:{})})));
 };
 const submit=statusBatch.start;
 return <s-page heading="JILL HQ — WORK / Contact Us" inlineSize="large">
  <s-section>
   <main aria-label="Verified Contact Us tickets">
    <h2>Contact Us inbox</h2>
    {!ready?<p role="status">{data.code==="not_connected"?
      "Contact Us tickets are disabled in this WORK release.":
      data.code==="access_denied"?"Only an authorized WORK owner can open these tickets.":
      "The Contact Us ticket source is temporarily unavailable."}</p>:<>
       <p role="status">
        {typeof data.matching_total==="number"
         ?`${rows.length} shown · ${data.matching_total} matching tickets`
         :`${rows.length} verified Contact Us ${rows.length===1?"ticket":"tickets"}`}
       </p>
       {data.organizationUnavailable&&<p role="status">Contact folders are temporarily unavailable.</p>}
       {canOrganize&&<nav aria-label="Contact folders" className="jill-inbox__views">
        {placements.map(([key,label])=><button type="button" key={key} aria-pressed={placement===key}
         onClick={()=>navigateFolder(key)}>{label}</button>)}
       </nav>}
       {canOrganize&&data.folders&&<WorkManagementFolders folders={data.folders} selectedFolder={placement}
        selectFolder={id=>{if(WORK_MANAGEMENT_FOLDER_ID.test(id))navigateFolder(id as Placement);}}
        action="/app/contacts?management=folder" summary="Manage Contact folders"
        navigationLabel="Custom Contact folders"/>}
       {(data.status_enabled||canOrganize)&&rows.length>0&&<div className="jill-inbox__selection-bar"
        role="group" aria-label="Contact selection and actions">
        <span>{active.length} selected{snapshot===null?" on this page":" across matching pages"}</span>
        <button type="button" disabled={blocked}
          onClick={()=>{if(active.length&&allVisibleSelected)clearSelection();
           else{clearSelection();setSelected(rows.map(row=>row.ticket_id));}}}>
          {active.length&&allVisibleSelected?"Clear selection":
           data.matching_total===rows.length&&!data.page
            ?`Select all ${rows.length} matching tickets`:"Select this page"}
        </button>
        {canOrganize&&typeof data.matching_total==="number"&&data.matching_total>rows.length&&
         data.matching_total<=WORK_CONTACT_SELECTION_LIMIT&&snapshot===null&&<button type="button"
          disabled={blocked} onClick={()=>{
           selectionLoading.current=placement;
           selectionFetcher.load("/app/contacts?selection=matching&folder="+placement);
          }}>Select all {data.matching_total} matching tickets</button>}
        {selectionNotice&&<p role="status">{selectionNotice}</p>}
        {typeof data.matching_total==="number"&&data.matching_total>WORK_CONTACT_SELECTION_LIMIT&&
         <p>Folders over {WORK_CONTACT_SELECTION_LIMIT} tickets currently support page selection.</p>}
        {data.status_enabled&&placement!=="trash"&&<>
        <label>Status <select value={target} disabled={blocked}
          onChange={event=>setTarget(event.target.value)}>
          <option value="reviewing">Under review</option>
          <option value="waiting_customer">Waiting for customer</option>
          <option value="resolved">Resolved</option>
        </select></label>
        <button type="button" disabled={blocked||!eligible.length}
          onClick={()=>submit(eligible.map(row=>({ticket_id:row.ticket_id,
            operation_id:"jill:work:contact:status:"+crypto.randomUUID(),
            expected_revision:row.revision,expected_status:row.status,next_status:target})))}>
          Update status ({eligible.length})
        </button>
        </>}
        {canOrganize&&(placement==="trash"
         ?<button type="button" disabled={blocked||!active.length} onClick={()=>organize("restore_trash")}>Restore from Trash</button>
         :<>
          <button type="button" disabled={blocked||!active.length} onClick={()=>organize(placement==="archive"?"restore":"remove")}>
           {placement==="archive"?"Restore from Archive":"Archive"}</button>
          {placement!=="archive"&&<button type="button" disabled={blocked||!active.length}
           onClick={()=>organize(placement==="inbox"?"move_follow_up":"move_inbox")}>
           {placement==="inbox"?"Move to Follow up":"Move to Inbox"}</button>}
          {Boolean(data.folders?.some(folder=>folder.folder_id!==placement))&&
           <select aria-label="Move selected tickets to folder" value="" disabled={blocked||!active.length}
            onChange={event=>{if(event.target.value)organize("move_folder",event.target.value);}}>
            <option value="">Move to folder…</option>
            {data.folders?.filter(folder=>folder.folder_id!==placement).map(folder=>
             <option key={folder.folder_id} value={folder.folder_id}>{folder.name}</option>)}
           </select>}
          <button type="button" disabled={blocked||!active.length} onClick={()=>organize("trash")}>Move to Trash</button>
         </>)}
        {pending.length>0&&<button type="button" disabled={busy}
          onClick={()=>submit(pending)}>Retry original updates ({pending.length})</button>}
       </div>}
       {organizationReceipt&&<p role="status">{organizationReceipt.results
        ?`${organizationReceipt.results.filter(row=>["committed","already_committed"].includes(row.outcome)).length} of ${organizationReceipt.results.length} tickets updated.`
        :"The ticket changes could not be confirmed."}</p>}
       {pendingOrganization.length>0&&<button type="button" disabled={busy}
        onClick={()=>submitOrganization(pendingOrganization)}>Retry original ticket changes</button>}
       {receipt&&<p role="status">{receipt.results
        ?`${receipt.results.filter(row=>row.ok).length} updated of ${receipt.results.length}. ${receipt.results.filter(row=>!row.ok).length} need attention.`
        :"Contact updates could not be confirmed. Retry the original updates."}</p>}
       {rows.length===0?<p>{canOrganize?"No tickets in this folder.":"No verified tickets in the WORK source."}</p>:
        <table className="jill-contact-inbox__table">
         <thead><tr>
          {(data.status_enabled||canOrganize)&&<th scope="col">Select</th>}
          <th scope="col">Ticket</th>
          <th scope="col">Reason</th>
          <th scope="col">Status</th>
          <th scope="col">Last update</th>
         </tr></thead>
         <tbody>{rows.map(item=><tr key={item.ticket_id}>
          {(data.status_enabled||canOrganize)&&<td><input type="checkbox" aria-label={"Select "+item.ticket_id}
           disabled={blocked} checked={selected.includes(item.ticket_id)}
           onChange={event=>{const checked=event.target.checked;setSelected(previous=>checked
            ?[...previous,item.ticket_id]:previous.filter(id=>id!==item.ticket_id));}}/></td>}
          <td><Link to={"/app/contacts/"+encodeURIComponent(item.ticket_id)}>{item.ticket_id}</Link></td>
          <td>{item.reason}</td>
          <td>{item.status}</td>
          <td>{new Date(item.updated_at_ms).toLocaleString()}</td>
         </tr>)}</tbody>
        </table>}
       {canOrganize&&((data.page??0)>0||data.has_more)&&<nav aria-label="Contact ticket pages">
        <button type="button" disabled={blocked||!data.page}
         onClick={()=>navigateFolder(placement,(data.page??0)-1)}>Previous page</button>
        <button type="button" disabled={blocked||!data.has_more}
         onClick={()=>navigateFolder(placement,(data.page??0)+1)}>Next page</button>
       </nav>}
       {data.messagingEnabled&&<p>Open a ticket to check whether you can reply in My JILL.</p>}
     </>}
   </main>
  </s-section>
 </s-page>;
}
