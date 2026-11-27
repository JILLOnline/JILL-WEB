import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {WorkContactPaging} from "../components/WorkContactPaging";
import {Link,useFetcher,useRouteLoaderData,useSearchParams} from "react-router";
import {archiveReason,filterArchivedRequests,partitionWorkRequests,WORK_ARCHIVE_FILTERS}
  from "../../../work-request-archive-model.mjs";
import {
  customerStatusLabel,internalStatusLabel,requestShortId,dateLabel,
  selectInboxRecords,INBOX_FILTERS,
} from "../../../inbox-display.mjs";
import {matchesWorkRequestFilter,sortWorkDashboardRequests,workPlanningDay,
  WORK_REQUEST_FILTERS} from "../../../work-hq-home-priorities.mjs";
import {useWorkRequestDetailSearch} from "../components/useWorkRequestDetailSearch";
import "../visuals/styles/shared/inbox.css";
import "../visuals/styles/shared/request-detail.css";
import {WorkOrderDetailsContent} from "../components/WorkOriginalRequestDetails";
import {WorkRequestQuickActions} from "../components/WorkRequestQuickActions";
import {WorkRequestBulkEdit} from "../components/WorkRequestBulkEdit";
import {contactClaimLabel,contactReasonLabel,contactStatusLabel,contactTicketPath,
  CONTACT_REQUEST_STATUSES,matchesContactSearch,matchesContactWorkFilter,WORK_REQUEST_TYPES,type ContactRow,type ContactSource} from "../work-contact-navigation";
import {JillChevronDown} from "../components/JillChevronDown";
import "../visuals/styles/shared/request-actions.css";
import "../visuals/styles/screens/hq-request-management.css";

type InboxRecord={
  submission_id:string;
  revision:number;
  customer_status:string;
  internal_status:string;
  submitted_at:string;
  updated_at:string;
  date_needed:string;
  fulfillment:string;
  item_count:number;
  request_type?:"event";
};
type ManagementAction="remove"|"restore"|"trash"|"restore_trash"|"move_follow_up"|"move_inbox"|"move_folder";
type ManagementState={submission_id:string;is_removed:boolean;is_trashed:boolean;management_revision:number;
  folder:string};
type RequestFolder={folder_id:string;name:string;revision:number};
type FolderCommand={folder_id:string;name:string;expected_revision:number;operation_id:string};
type ManagementResult={submission_id:string;operation_id:string;outcome:string};
type ArchiveModel={ok:boolean;code:string;enabled?:boolean;removed_ids?:string[];
  states?:ManagementState[];results?:ManagementResult[];committed_count?:number;
  total_count?:number;folders?:RequestFolder[]};
type InboxModel={
  state:"ready"|"source_not_connected"|"source_unavailable"|"access_denied";
  requestsConnected:boolean;
  contactSource?:ContactSource|null;
  records:InboxRecord[];
  readOnly:boolean;
  controlsEnabled?:boolean;
  // Only trusted server auth may eventually populate this field; no role grants here.
  verifiedRole?:"owner"|"order_manager";
};

const STATUS_TONE:Record<string,string>={
  received:"received",reviewing:"reviewing",awaiting_approval:"waiting",
  in_production:"working",ready_pickup:"ready",on_hold:"waiting",
  cancelled:"muted",completed:"ready",
};
function RequestSummaryCells({customer,id,type,description,status,tone,stage,needed,submitted,removed}:{
  customer:ReactNode;id:string;type:string;description?:string;status:string;tone:string;
  stage?:ReactNode;needed?:string;submitted:string;removed?:boolean;
}){
  return <>
    <span className="jill-inbox__cell jill-inbox__cell--customer" data-label="Customer">{customer}</span>
    <span className="jill-inbox__cell jill-inbox__cell--request" data-label="Request">
      <span className="jill-inbox__request-id">#{requestShortId(id)}</span>
      <span className="jill-workspace__badge" data-status={type==="Contact Us"?"contact":"request-type"}>{type}</span>
      {description&&<small className="jill-inbox__cell-muted">{description}</small>}
    </span>
    <span className="jill-inbox__cell jill-inbox__cell--status" data-label="Status">
      <span className={"jill-inbox__status jill-inbox__status--"+tone}>
        <span className="jill-inbox__status-dot" aria-hidden="true"/>{status}
      </span>
      {removed&&<span className="jill-inbox__archive-stamp">Removed</span>}
    </span>
    <span className="jill-inbox__cell jill-inbox__cell--stage" data-label="Stage">
      {stage??<span className="jill-inbox__cell-muted">—</span>}
    </span>
    <span className="jill-inbox__cell jill-inbox__cell--needed" data-label="Needed by">
      {needed?<span title={needed}>{dateLabel(needed)}</span>:<span className="jill-inbox__cell-muted">—</span>}
    </span>
    <span className="jill-inbox__cell jill-inbox__cell--submitted" data-label="Submitted">
      <time dateTime={submitted} title={dateLabel(submitted,{includeTime:true})}>{dateLabel(submitted)}</time>
    </span>
  </>;
}

function ContactRequestCard({item}:{item:ContactRow}){
  const tone=STATUS_TONE[item.status]??(item.status==="resolved"?"ready":"waiting");
  return <article className={"jill-inbox__card jill-inbox__card--"+tone}>
    <div className="jill-inbox__row">
      <Link className="jill-inbox__row-trigger" to={contactTicketPath(item.ticket_id,"requests")}
        aria-label={"Open Contact Us ticket #"+requestShortId(item.ticket_id)}>
        <RequestSummaryCells customer={contactClaimLabel(item)} id={item.ticket_id} type="Contact Us"
          description={contactReasonLabel(item.reason)} status={contactStatusLabel(item.status)}
          tone={tone} submitted={new Date(item.created_at_ms).toISOString()}/>
      </Link>
      <div className="jill-inbox__cell jill-inbox__cell--actions" data-label="Actions">
        {item.customer_reply_enabled&&<Link className="jill-button jill-button--quiet"
          to={contactTicketPath(item.ticket_id,"messages")}>Open in Messages</Link>}
      </div>
    </div>
  </article>;
}
function ArchiveControl({item,removed,trashed,folder,folders,enabled,pending,onManage}:{
  item:InboxRecord;removed:boolean;trashed:boolean;folder:string;folders:RequestFolder[];enabled:boolean;pending:boolean;
  onManage:(action:ManagementAction,items:InboxRecord[],destination?:string)=>void;
}) {
  if(!enabled)return null;
  return <div className="jill-inbox__archive-control">
    {trashed?<button type="button" disabled={pending}
      onClick={()=>onManage("restore_trash",[item])}>Restore from Trash</button>:<>
    <button type="button" disabled={pending}
      onClick={()=>{
        const action=removed?"restore":"remove";
        if(!removed&&!window.confirm(
          "Move this request to Archive? The original order will NOT be deleted."))return;
        onManage(action,[item]);
      }}>
      {pending?"Updating…":removed?"Restore request":"Move to Archive"}
    </button>
    <button type="button" disabled={pending} onClick={()=>{
      if(window.confirm("Move this request to Trash? You can restore it later. Existing bookings remain active."))
        onManage("trash",[item]);
    }}>Move to Trash</button>
    <button type="button" disabled={pending}
      onClick={()=>onManage(folder!=="inbox"?"move_inbox":"move_follow_up",[item])}>
      {folder!=="inbox"?"Move to Inbox":"Move to Follow up"}</button>
    {folders.length>0&&<select aria-label={`Move request ${item.submission_id} to folder`}
      disabled={pending} value="" onChange={event=>{
        const destination=event.target.value;
        if(destination)onManage("move_folder",[item],destination);
      }}>
      <option value="">Move to folder…</option>
      {folders.filter(option=>option.folder_id!==folder).map(option=>
        <option key={option.folder_id} value={option.folder_id}>{option.name}</option>)}
    </select>}</>}
  </div>;
}
function RequestCard({item,controlsEnabled,archiveEnabled,removed,trashed,folder,folders,selected,
  managementPending,onSelected,onManage}:{
  item:InboxRecord;controlsEnabled:boolean;archiveEnabled:boolean;
  removed:boolean;trashed:boolean;folder:string;folders:RequestFolder[];selected:boolean;managementPending:boolean;
  onSelected:(selected:boolean)=>void;
  onManage:(action:ManagementAction,items:InboxRecord[],destination?:string)=>void;
}) {
  const statusTone=STATUS_TONE[item.customer_status]??"muted";
  type OrderModel=NonNullable<Parameters<typeof WorkOrderDetailsContent>[0]["model"]>;
  const orderDetails=useFetcher<OrderModel>();
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [editorHost,setEditorHost]=useState<HTMLDivElement|null>(null);
  const bindEditorHost=useCallback((node:HTMLDivElement|null)=>{
    // Selection rerenders must not briefly clear the portal and discard a draft.
    if(node)setEditorHost(node);
  },[]);
  const cardNode=useRef<HTMLElement|null>(null);
  const requestedId=useRef<string|null>(null);
  // The nine-field canonical list intentionally contains no customer PII.
  // Read the verified name only from the existing signed exact-ID Owner route,
  // and only for cards near the viewport. Never cache names or guess from email.
  useEffect(()=>{
    const node=cardNode.current;
    if(!node)return;
    const loadName=()=>{
      if(requestedId.current===item.submission_id)return;
      requestedId.current=item.submission_id;
      orderDetails.load("/app/requests/"+encodeURIComponent(item.submission_id));
    };
    if(typeof IntersectionObserver==="undefined"){loadName();return;}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){
        observer.disconnect();
        loadName();
      }
    },{rootMargin:"120px 0px"});
    observer.observe(node);
    return ()=>observer.disconnect();
  },[item.submission_id,orderDetails.load]);
  const original=orderDetails.data;
  const customerName=original?.state==="ready"&&
    original.detail?.submission_id===item.submission_id&&
    typeof original.detail.customer?.name==="string"
      ?original.detail.customer.name.trim():null;
  const toggleDetails=()=>{
    const next=!detailsOpen;
    setDetailsOpen(next);
    if(!next)return;
    if(requestedId.current!==item.submission_id){
      requestedId.current=item.submission_id;
      orderDetails.load("/app/requests/"+encodeURIComponent(item.submission_id));
    }
    // Expanded details occupy a normal full-width row beneath the summary.
    // Scroll within the Shopify frame without locking or moving its parent.
    requestAnimationFrame(()=>{
      const node=cardNode.current;
      if(!node)return;
      const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      node.scrollIntoView({block:"nearest",inline:"nearest",
        behavior:reduced?"auto":"smooth"});
    });
  };
  return <article ref={cardNode}
    className={"jill-inbox__card jill-inbox__card--"+statusTone+
      (detailsOpen?" jill-inbox__card--expanded":"")}>
    <div className="jill-inbox__row">
      {archiveEnabled&&<label className="jill-inbox__select-row">
        <span className="jill-inbox__sr-only">Select request #{requestShortId(item.submission_id)}</span>
        <input type="checkbox" checked={selected}
          onChange={event=>onSelected(event.target.checked)}
          onClick={event=>event.stopPropagation()}/>
      </label>}
      <button type="button" className="jill-inbox__row-trigger"
        aria-expanded={detailsOpen}
        aria-controls={"jill-inbox-details-"+requestShortId(item.submission_id)}
        aria-label={(detailsOpen?"Hide":"Show")+" order details for request #"+
          requestShortId(item.submission_id)}
        onClick={toggleDetails}>
      <RequestSummaryCells id={item.submission_id}
        type={item.request_type==="event"?"Event":"Custom Order"}
        customer={customerName
          ?<span className="jill-inbox__customer-name" title={customerName}>{customerName}</span>
          :<span className="jill-inbox__customer-unverified">Name unavailable</span>}
        status={customerStatusLabel(item.customer_status)} tone={statusTone} removed={removed}
        stage={item.internal_status!=="none"?
          <span className="jill-inbox__internal">{internalStatusLabel(item.internal_status)}</span>:null}
        needed={item.date_needed} submitted={item.submitted_at}/>
      </button>
      <div className="jill-inbox__cell jill-inbox__cell--actions" data-label="Actions">
        {!trashed&&<WorkRequestQuickActions record={item} enabled={controlsEnabled}
          direct editorHost={editorHost}/>}
        <ArchiveControl item={item} removed={removed} trashed={trashed} folder={folder} folders={folders}
          enabled={archiveEnabled} pending={managementPending} onManage={onManage}/>
      </div>
      <button type="button" className="jill-inbox__row-end"
        aria-label={(detailsOpen?"Hide":"Show")+" order details for request #"+
          requestShortId(item.submission_id)}
        aria-expanded={detailsOpen}
        aria-controls={"jill-inbox-details-"+requestShortId(item.submission_id)}
        onClick={toggleDetails}>
        <JillChevronDown/>
      </button>
      <div className="jill-inbox__editor-slot" ref={bindEditorHost}
        id={"jill-inbox-editor-"+requestShortId(item.submission_id)}/>
    </div>
    <section className="jill-inbox__order-details"
      id={"jill-inbox-details-"+requestShortId(item.submission_id)}
      hidden={!detailsOpen}
      aria-label={"Order details for request #"+requestShortId(item.submission_id)}>
      {detailsOpen?<>
        <div className="jill-inbox__details-heading">
          <strong>ORDER DETAILS · #{requestShortId(item.submission_id)}</strong>
          <Link to={"/app/requests/"+encodeURIComponent(item.submission_id)}>
            Open full request <span aria-hidden="true">→</span>
          </Link>
        </div>
        {orderDetails.state!=="idle"||!orderDetails.data
          ?<p role="status">Loading order details…</p>
          :<WorkOrderDetailsContent model={orderDetails.data}
            submissionId={item.submission_id} stacked/>}
      </>:null}
    </section>
  </article>;
}

export default function WorkMerchantInbox() {
  const data=useRouteLoaderData("routes/app.requests.layout") as InboxModel;
  const [params,setParams]=useSearchParams();
  const contact=data.contactSource;
  const type=WORK_REQUEST_TYPES.some(([id])=>id===params.get("type"))?params.get("type"):"all";
  const requestedFocus=params.get("focus");
  const focus=WORK_REQUEST_FILTERS.some(([id])=>id===requestedFocus)?requestedFocus!:"all";
  const today=workPlanningDay();
  const clearFocus=()=>{
    if(!params.has("focus"))return;
    setParams(previous=>{
      const next=new URLSearchParams(previous);
      next.delete("focus");
      return next;
    },{replace:true});
  };
  const [query,setQuery]=useState("");
  const [view,setView]=useState("active");
  const [status,setStatus]=useState("all");
  const [sort,setSort]=useState("recent");
  const archiveFetch=useFetcher<ArchiveModel>();
  const managementFetch=useFetcher<ArchiveModel>();
  const folderFetch=useFetcher<ArchiveModel>({key:"request-folder-management"});
  const [folderName,setFolderName]=useState("");
  const [folderTarget,setFolderTarget]=useState("");
  const [pendingFolder,setPendingFolder]=useState<FolderCommand|null>(null);
  const [folderNotice,setFolderNotice]=useState("");
  const lastFolderResult=useRef<ArchiveModel|undefined>(undefined);
  const {search,searching,startSearch,loadMore,clearSearch}=useWorkRequestDetailSearch(data.records.length);
  const [archiveRefresh,setArchiveRefresh]=useState(0);
  const [selectedIds,setSelectedIds]=useState<Set<string>>(()=>new Set());
  const [managementMessage,setManagementMessage]=useState("");
  const [pendingOperations,setPendingOperations]=useState<Array<{
    submission_id:string;action:ManagementAction;source_revision:number;
    management_revision:number;operation_id:string;folder_destination?:string}>>([]);
  const lastManagementResult=useRef<ArchiveModel|undefined>(undefined);
  // Soft-removal overlay is a separate, gated Owner+D1 read. If the feature
  // is off, status-based archives still work; no removed orders are guessed.
  const managementScope=useMemo(()=>{
    const params=new URLSearchParams({scope:"page"});
    for(const record of data.records)params.append("id",record.submission_id);
    return "/app/requests/archive?"+params;
  },[data.records]);
  useEffect(()=>{archiveFetch.load(managementScope);},
    [archiveRefresh,managementScope]);
  const archiveReady=archiveFetch.data?.ok===true &&
    archiveFetch.data.enabled===true;
  const folders=useMemo(()=>archiveReady?archiveFetch.data?.folders??[]:[],
    [archiveReady,archiveFetch.data]);
  const folderToRename=folders.find(folder=>folder.folder_id===folderTarget);
  const sendFolder=(command:FolderCommand)=>{
    setPendingFolder(command);
    folderFetch.submit(command,{method:"post",action:"/app/requests/archive?manage=folder",encType:"application/json"});
  };
  useEffect(()=>{
    const result=folderFetch.data;
    if(folderFetch.state!=="idle"||!result||result===lastFolderResult.current)return;
    lastFolderResult.current=result;
    if(result.ok){
      setPendingFolder(null);
      setFolderNotice("Folder saved.");
      setFolderTarget("");
      setFolderName("");
      setArchiveRefresh(value=>value+1);
    }else if(result.code==="folder_unconfirmed")setFolderNotice("Folder change could not be confirmed. Retry original change.");
    else{
      setPendingFolder(null);
      setFolderNotice(result.code==="folder_name_in_use"?"That folder name is already in use.":
        result.code==="invalid_folder_name"?"Choose a unique folder name of 1–60 characters.":
        "Folder could not be saved. Check the latest folder names and try again.");
      setArchiveRefresh(value=>value+1);
    }
  },[folderFetch.data,folderFetch.state]);
  const removedIds=useMemo(()=>archiveReady &&
    Array.isArray(archiveFetch.data?.removed_ids)
      ?archiveFetch.data.removed_ids:[],
    [archiveReady,archiveFetch.data]);
  const removedSet=useMemo(()=>new Set(removedIds),[removedIds]);
  const managementById=useMemo(()=>new Map(
    (archiveReady&&Array.isArray(archiveFetch.data?.states)
      ?archiveFetch.data.states:[]).map(row=>[row.submission_id,row])),
    [archiveReady,archiveFetch.data]);
  const inboxRecords=useMemo(()=>data.records.filter(row=>!managementById.get(row.submission_id)?.is_trashed),
    [data.records,managementById]);
  const trashRecords=useMemo(()=>data.records.filter(row=>managementById.get(row.submission_id)?.is_trashed),
    [data.records,managementById]);
  const grouped=useMemo(()=>partitionWorkRequests(inboxRecords,{removedIds}),
    [inboxRecords,removedIds]);
  const followUps=useMemo(()=>(grouped.active as readonly InboxRecord[])
    .filter(row=>managementById.get(row.submission_id)?.folder==="follow_up"),
    [grouped.active,managementById]);
  const selected=useMemo(()=>{
    if(view==="active")return (grouped.active as readonly InboxRecord[])
      .filter(row=>(managementById.get(row.submission_id)?.folder??"inbox")==="inbox"&&
        matchesWorkRequestFilter(row,focus,today));
    if(view==="follow_up")return followUps;
    if(view==="archive")return grouped.archive;
    if(view==="trash")return trashRecords;
    if(view.startsWith("folder:"))return (grouped.active as readonly InboxRecord[])
      .filter(row=>managementById.get(row.submission_id)?.folder===view);
    return inboxRecords;
  },[view,grouped,inboxRecords,trashRecords,focus,today,followUps,managementById]);
  const visible=useMemo(()=>{
    const pool=view==="archive"
      ?filterArchivedRequests(selected,status,removedIds):selected;
    const allowed=view==="archive"?"all":status;
    const matching=selectInboxRecords(pool,{query:"",status:allowed,sort});
    const ordered=sort==="priority"?sortWorkDashboardRequests(matching,today):matching;
    const textQuery=query.trim().toLowerCase();
    if(!textQuery)return ordered;
    const local=selectInboxRecords(pool,{query,status:allowed,sort});
    const matched=new Set(local.map(r=>r.submission_id));
    if(search?.query===query.trim())
      for(const id of search.matches)matched.add(id);
    return ordered.filter(row=>matched.has(row.submission_id));
  },[selected,view,status,sort,query,search,removedIds,today]);
  const contacts=contact?.records??[];
  const selectedContacts=contacts.filter(row=>
    (view==="all"||(view==="archive"&&row.status==="resolved")||
      (view==="active"&&row.status!=="resolved"))&&
    (view!=="active"||matchesContactWorkFilter(row,focus)));
  const typeOrders=(item:InboxRecord)=>type==="all"||type===(item.request_type??"custom_order");
  const visibleOrders=visible.filter(typeOrders);
  const matchingContacts=(type==="all"||type==="contact")?selectedContacts.filter(row=>
    (status==="all"||row.status===status)&&matchesContactSearch(row,query)):[];
  const results=[
    ...visibleOrders.map(item=>({kind:"request" as const,item,created:Date.parse(item.submitted_at)})),
    ...matchingContacts.map(item=>({kind:"contact" as const,item,created:item.created_at_ms})),
  ];
  if(matchingContacts.length&&(sort==="recent"||sort==="oldest"))
    results.sort((a,b)=>(sort==="oldest"?1:-1)*(a.created-b.created));
  const total=selected.filter(typeOrders).length+(type==="all"||type==="contact"?selectedContacts.length:0);
  const selectedRecords=visibleOrders.filter(row=>selectedIds.has(row.submission_id));
  const allVisibleSelected=visibleOrders.length>0&&selectedRecords.length===visibleOrders.length;
  const someVisibleSelected=selectedRecords.length>0&&!allVisibleSelected;
  const archivableSelection=selectedRecords.filter(row=>!removedSet.has(row.submission_id));
  const restorableSelection=selectedRecords.filter(row=>removedSet.has(row.submission_id));
  const setChecked=(id:string,checked:boolean)=>setSelectedIds(current=>{
    const next=new Set(current);if(checked)next.add(id);else next.delete(id);return next;
  });
  const clearSelection=()=>setSelectedIds(new Set());
  const submitManagement=(action:ManagementAction,items:InboxRecord[],destination?:string)=>{
    if(!items.length||pendingOperations.length||managementFetch.state!=="idle"||
      archiveFetch.state!=="idle")return;
    const operations=items.map(item=>({submission_id:item.submission_id,action,
      source_revision:item.revision,
      management_revision:managementById.get(item.submission_id)?.management_revision??0,
      operation_id:"jill:work:archive:"+action+":"+crypto.randomUUID(),
      ...(destination?{folder_destination:destination}:{})}));
    setPendingOperations(operations);
    setManagementMessage("");
    managementFetch.submit({operations},{method:"post",action:"/app/requests/archive",
      encType:"application/json"});
  };
  useEffect(()=>{
    if(managementFetch.state!=="idle"||!managementFetch.data||
      lastManagementResult.current===managementFetch.data)return;
    lastManagementResult.current=managementFetch.data;
    if(!managementFetch.data.results){
      setManagementMessage("The operation could not be confirmed. Retry the original operation.");
      return;
    }
    const results=managementFetch.data.results;
    const unresolved=new Set(results.filter(row=>
      !["committed","already_committed"].includes(row.outcome))
      .map(row=>row.submission_id));
    const resolved=new Set(results.filter(result=>
      !["unconfirmed","source_unavailable"].includes(result.outcome)).map(result=>result.operation_id));
    setPendingOperations(current=>current.filter(operation=>!resolved.has(operation.operation_id)));
    setSelectedIds(current=>new Set([...current].filter(id=>unresolved.has(id))));
    const saved=managementFetch.data.committed_count??0;
    const uncertain=results.filter(row=>["unconfirmed","source_unavailable"].includes(row.outcome)).length;
    setManagementMessage(unresolved.size
      ?`${saved} of ${results.length} requests saved. ${unresolved.size} need review.${uncertain?` ${uncertain} uncertain operation${uncertain===1?"":"s"} will retry with the same operation ID after readback.`:" Refresh stale request state before retrying."}`
      :`${saved} request${saved===1?"":"s"} saved. Reloading the authoritative archive state…`);
    setArchiveRefresh(n=>n+1);
  },[managementFetch.state,managementFetch.data]);
  const startFullSearch=()=>{
    if(query.trim().length<2||searching)return;
    clearFocus();setView("all");setStatus("all");clearSelection();
    startSearch(query);
  };
  const accessLabel=data.state==="access_denied"?"REQUEST PERMISSIONS":
    data.state==="ready"&&data.verifiedRole==="order_manager"?"SELLER":
    data.state==="ready"?"MANAGEMENT":"ACCESS UNVERIFIED";
  return <s-page heading={contact?"JILL HQ — WORK / Requests":"JILL HQ — WORK / Custom Orders"} inlineSize="large">
    <s-section>
      <main className="jill-inbox" aria-label="JILL HQ Requests">
        <div className="jill-inbox__nav">
          <Link to="/app" className="jill-inbox__back">← Home</Link>
          <span className="jill-inbox__access-badge">
            {accessLabel}
          </span>
        </div>
        {data.state==="source_not_connected"
          ? <s-banner tone="warning">
              The canonical WORK Google QA merchant feed is not connected.
              Requests remain in their original source; no count is available.
            </s-banner>
          : data.state==="source_unavailable"
            ? <s-banner tone="critical">
                The request source is temporarily unavailable. No cached records are shown.
              </s-banner>
            : data.state==="access_denied"
              ? <s-banner tone="critical">
                  Merchant inbox access is not authorized for this account.
                </s-banner>
              : null}
        {contact&&contact.state!=="verified"&&<s-banner tone="warning">
          Contact Us tickets are temporarily unavailable.
        </s-banner>}
        {(data.state==="ready"||contact?.state==="verified")&&<>
                  <nav className="jill-inbox__views" aria-label="Request folders">
                    {(["active","follow_up","archive","all","trash"] as const)
                      .filter(folder=>!["trash","follow_up"].includes(folder)||(archiveReady&&type!=="contact")).map(folder=>
                      <button type="button" key={folder}
                        aria-pressed={view===folder}
                        onClick={()=>{clearFocus();setView(folder);setStatus("all");clearSelection();}}>
                        {folder==="active"?"Inbox":folder==="follow_up"?"Follow up":
                          folder==="archive"?"Archive":folder==="trash"?"Trash":"All requests"}
                      </button>)}
                  </nav>
                  {archiveReady&&type!=="contact"&&Array.isArray(archiveFetch.data?.folders)&&<>
                    {folders.length>0&&<nav className="jill-inbox__views" aria-label="Custom request folders">
                      {folders.map(folder=><button type="button" key={folder.folder_id}
                        aria-pressed={view===folder.folder_id}
                        onClick={()=>{clearFocus();setView(folder.folder_id);setStatus("all");clearSelection();}}>
                        {folder.name}
                      </button>)}
                    </nav>}
                    <details>
                      <summary>Manage request folders</summary>
                      <form className="jill-inbox__selection-bar" onSubmit={event=>{
                        event.preventDefault();
                        if(!folderName.trim()||pendingFolder||folderFetch.state!=="idle")return;
                        sendFolder({folder_id:folderToRename?.folder_id??"folder:"+crypto.randomUUID(),
                          name:folderName,expected_revision:folderToRename?.revision??0,
                          operation_id:"jill:work:folder:"+crypto.randomUUID()});
                      }}>
                        <label>Folder <select aria-label="Folder to manage" value={folderTarget} disabled={Boolean(pendingFolder)}
                          onChange={event=>{
                            const target=event.target.value;
                            setFolderTarget(target);
                            setFolderName(folders.find(folder=>folder.folder_id===target)?.name??"");
                          }}>
                          <option value="">New folder</option>
                          {folders.map(folder=><option key={folder.folder_id} value={folder.folder_id}>{folder.name}</option>)}
                        </select></label>
                        <label>Folder name <input value={folderName} required maxLength={60} disabled={Boolean(pendingFolder)}
                          onChange={event=>setFolderName(event.target.value)}/></label>
                        <button type="submit" disabled={Boolean(pendingFolder)||!folderName.trim()}>
                          {folderToRename?"Rename folder":"Create folder"}
                        </button>
                        {pendingFolder&&folderFetch.state==="idle"&&<button type="button"
                          onClick={()=>sendFolder(pendingFolder)}>Retry original change</button>}
                      </form>
                      {folderNotice&&<p role="status">{folderNotice}</p>}
                    </details>
                  </>}
                  {view==="active"&&focus!=="all"&&<p className="jill-inbox__archive-note">
                    {WORK_REQUEST_FILTERS.find(([id])=>id===focus)?.[1]}{" "}
                    <button type="button" onClick={clearFocus}>Clear dashboard filter</button>
                  </p>}
                  {view==="archive"?
                    <p className="jill-inbox__archive-note">
                      Cancelled and completed requests stay here automatically.
                      {archiveReady
                        ?" Removed requests are recoverable and are never erased from the original source."
                        :" Recoverable removal is held until the secure WORK archive is enabled."}
                    </p>:null}
                  <div className="jill-inbox__toolbar" aria-label="Filter requests">
                    {contact&&<label>Request type
                      <span className="jill-ui__select">
                        <select value={type??"all"} onChange={event=>{
                          const value=event.target.value;
                          setStatus("all");clearSearch();clearSelection();
                          if(value==="contact"&&(view==="trash"||view==="follow_up"||view.startsWith("folder:")))setView("active");
                          setParams(previous=>{
                            const next=new URLSearchParams(previous);
                            if(value==="all")next.delete("type");else next.set("type",value);
                            next.delete("focus");
                            return next;
                          });
                        }}>
                          {WORK_REQUEST_TYPES.map(([value,label])=><option key={value} value={value}>{label}</option>)}
                        </select>
                        <JillChevronDown/>
                      </span>
                    </label>}
                    <div className="jill-inbox__search">
                      <label htmlFor="jill-request-search">Search requests</label>
                      <form className="jill-inbox__search-form" onSubmit={event=>{
                        event.preventDefault();if(type!=="contact")startFullSearch();
                      }}>
                        <input id="jill-request-search" type="search" value={query}
                          onChange={event=>{setQuery(event.target.value);clearSearch();clearSelection();}}
                          placeholder={type==="contact"?"Ticket ID, reason or claim status":"Name, item or request number"}
                          maxLength={80} autoComplete="off"
                          aria-label="Search requests and order details"/>
                        {type!=="contact"&&<button type="submit" disabled={query.trim().length<2||searching}>
                          {searching?"Searching…":"Search details"}
                        </button>}
                      </form>
                    </div>
                    <label>
                      Status
                      <span className="jill-ui__select">
                      <select value={status} onChange={event=>{setStatus(event.target.value);clearSelection();}}>
                        {(type==="contact"?
                          [["all","All statuses"],...CONTACT_REQUEST_STATUSES]:
                          view==="archive"?WORK_ARCHIVE_FILTERS:INBOX_FILTERS)
                          .filter(([value])=>view==="archive"||
                            view==="all"||!["cancelled","completed"].includes(value))
                          .map(([value,label])=>
                            <option key={value} value={value}>{label}</option>)}
                      </select>
                      <JillChevronDown/>
                      </span>
                    </label>
                    <label>
                      Sort
                      <span className="jill-ui__select">
                      <select value={sort} onChange={event=>setSort(event.target.value)}>
                        <option value="priority">Needs attention first</option>
                        <option value="recent">Newest first</option>
                        <option value="oldest">Oldest first</option>
                        <option value="needed">Needed date</option>
                      </select>
                      <JillChevronDown/>
                      </span>
                    </label>
                  </div>
                  {search&&search.query===query.trim()?
                    <div className="jill-inbox__search-progress" role="status" aria-live="polite">
                      {search.error?<span>{search.error}</span>:
                        <span>Full-detail search: examined {search.scanned} of {search.total}
                          {" "}verified requests · {search.matches.length} detail matches.
                          Only verified results are shown.</span>}
                      {!search.error&&search.next_cursor!==null&&
                        !searching?
                        <button type="button" onClick={loadMore}>Search next 6 requests</button>:null}
                      {searching?<span>Checking signed request details…</span>:null}
                    </div>:null}
                  <div className="jill-inbox__results-head">
                    <p role="status" aria-live="polite">
                      Showing {results.length} of {total}
                    </p>
                  </div>
                  {archiveReady&&visibleOrders.length?<div className="jill-inbox__selection-bar">
                    <label>
                      <input type="checkbox" checked={allVisibleSelected}
                        ref={node=>{if(node)node.indeterminate=someVisibleSelected;}}
                        onChange={event=>setSelectedIds(current=>{
                          const next=new Set(current);
                          for(const row of visibleOrders)event.target.checked
                            ?next.add(row.submission_id):next.delete(row.submission_id);
                          return next;
                        })}/>
                      Select requests on this page
                    </label>
                    <strong role="status" aria-live="polite">
                      {selectedRecords.length} request{selectedRecords.length===1?"":"s"} selected
                    </strong>
                    {selectedRecords.length?<>
                      {view!=="trash"&&<>
                      <button type="button" disabled={managementFetch.state!=="idle"||pendingOperations.length>0||
                          archivableSelection.length===0}
                        onClick={()=>{
                          const targets=archivableSelection;
                          if(targets.length&&window.confirm(
                            `Move ${targets.length} selected request${targets.length===1?"":"s"} to Archive? Original requests and bookings are unchanged.`))
                            submitManagement("remove",targets);
                        }}>
                        Archive selected{archivableSelection.length!==selectedRecords.length
                          ?` (${archivableSelection.length})`:""}
                      </button>
                      <button type="button" disabled={managementFetch.state!=="idle"||pendingOperations.length>0||
                          restorableSelection.length===0}
                        onClick={()=>submitManagement("restore",restorableSelection)}>
                        Restore selected{restorableSelection.length!==selectedRecords.length
                          ?` (${restorableSelection.length})`:""}
                      </button>
                      </>}
                      <button type="button" disabled={managementFetch.state!=="idle"||pendingOperations.length>0}
                        onClick={()=>{
                          if(view==="trash")submitManagement("restore_trash",selectedRecords);
                          else if(window.confirm(`Move ${selectedRecords.length} selected requests to Trash? You can restore them later. Existing bookings remain active.`))
                            submitManagement("trash",selectedRecords);
                        }}>{view==="trash"?"Restore selected from Trash":"Move selected to Trash"}</button>
                      {view!=="trash"&&(["inbox","follow_up"] as const).map(destination=>{
                        const targets=selectedRecords.filter(row=>
                          (managementById.get(row.submission_id)?.folder??"inbox")!==destination);
                        return <button type="button" key={destination}
                          disabled={!targets.length||managementFetch.state!=="idle"||pendingOperations.length>0}
                          onClick={()=>submitManagement(destination==="inbox"?"move_inbox":"move_follow_up",targets)}>
                          Move {targets.length} to {destination==="inbox"?"Inbox":"Follow up"}
                        </button>;
                      })}
                      {view!=="trash"&&folders.length>0&&<label>Move selected to folder
                        <select aria-label="Move selected to folder" value="" disabled={managementFetch.state!=="idle"||pendingOperations.length>0}
                          onChange={event=>{
                            const destination=event.target.value;
                            if(destination)submitManagement("move_folder",selectedRecords.filter(row=>
                              managementById.get(row.submission_id)?.folder!==destination),destination);
                          }}>
                          <option value="">Choose destination</option>
                          {folders.map(folder=><option key={folder.folder_id} value={folder.folder_id}>{folder.name}</option>)}
                        </select>
                      </label>}
                      <button type="button" className="jill-inbox__selection-clear"
                        onClick={clearSelection}>Clear selection</button>
                    </>:null}
                  </div>:null}
                  {data.controlsEnabled===true&&archiveReady&&<WorkRequestBulkEdit
                    rows={view==="trash"?[]:selectedRecords}
                    disabled={managementFetch.state!=="idle"||pendingOperations.length>0}
                    onSaved={ids=>setSelectedIds(previous=>new Set([...previous].filter(id=>!ids.includes(id))))}/>}
                  {managementMessage?<p className="jill-inbox__management-result"
                    role={managementFetch.data?.ok?"status":"alert"} aria-live="polite">
                    {managementMessage}
                  </p>:null}
                  {pendingOperations.length>0&&managementFetch.state==="idle"?
                    <button type="button" onClick={()=>managementFetch.submit(
                      {operations:pendingOperations},{method:"post",action:"/app/requests/archive",
                        encType:"application/json"})}>Retry original operation</button>:null}
                  {results.length
                    ? <div className={"jill-inbox__table"+(archiveReady&&visibleOrders.length?" jill-inbox__table--managed":"")} aria-label="Request rows">
                        <div className="jill-inbox__columns" aria-hidden="true">
                          {archiveReady&&visibleOrders.length>0&&<span>Select</span>}<span>Customer</span><span>Request</span>
                          <span>Status</span><span>Stage</span>
                          <span>Needed by</span><span>Submitted</span>
                          <span>Actions</span><span aria-hidden="true"/>
                        </div>
                        <div className="jill-inbox__cards">
                          {results.map(({kind,item})=>kind==="contact"?
                            <ContactRequestCard key={item.ticket_id} item={item}/>:
                            <RequestCard key={item.submission_id} item={item}
                              controlsEnabled={data.controlsEnabled===true}
                              archiveEnabled={archiveReady}
                              removed={removedSet.has(item.submission_id)}
                              trashed={view==="trash"}
                              folder={managementById.get(item.submission_id)?.folder??"inbox"} folders={folders}
                              selected={selectedIds.has(item.submission_id)}
                              managementPending={managementFetch.state!=="idle"||pendingOperations.length>0}
                              onSelected={checked=>setChecked(item.submission_id,checked)}
                              onManage={submitManagement}/>)}
                        </div>
                      </div>
                    : <div className="jill-inbox__empty" role="status">
                        {data.records.length+contacts.length===0
                          ? "No requests were returned by the verified source."
                          : view==="archive"&&grouped.archive.length===0
                            ? "No archived requests yet. Cancelled and completed orders will appear here."
                            : query&&search?.next_cursor!==null
                              ? "No matches in the scanned requests yet. Search the next batch to continue."
                              : "No requests match these filters. Try a different search or status."}
                      </div>}
                  {(type==="all"||type==="contact")&&<WorkContactPaging source={contact}/>}
                </>}

      </main>
    </s-section>
  </s-page>;
}
