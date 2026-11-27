import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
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
import {contactClaimLabel,contactReasonLabel,contactStatusLabel,contactTicketPath,
  CONTACT_REQUEST_STATUSES,matchesContactSearch,matchesContactWorkFilter,WORK_REQUEST_TYPES,type ContactRow,type ContactSource} from "../work-contact-navigation";
import {JillChevronDown} from "../components/JillChevronDown";
import "../visuals/styles/shared/request-actions.css";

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
type ArchiveModel={ok:boolean;code:string;enabled?:boolean;removed_ids?:string[]};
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
function ArchiveControl({item,removed,enabled,onSaved}:{
  item:InboxRecord;removed:boolean;enabled:boolean;onSaved:()=>void;
}) {
  const fetcher=useFetcher<{ok:boolean;code:string}>();
  const op=useRef<string|null>(null);
  const done=useRef(false);
  useEffect(()=>{
    if(fetcher.state!=="idle"||!fetcher.data||done.current)return;
    done.current=true;
    if(fetcher.data.ok===true){onSaved();}
  },[fetcher.state,fetcher.data,onSaved]);
  if(!enabled)return null;
  const pending=fetcher.state!=="idle";
  return <div className="jill-inbox__archive-control">
    <button type="button" disabled={pending||Boolean(fetcher.data&&!fetcher.data.ok)}
      onClick={()=>{
        const action=removed?"restore":"remove";
        if(!removed&&!window.confirm(
          "Move this request to Archive? The original order will NOT be deleted."))return;
        const id="jill:work:archive:"+action+":"+crypto.randomUUID();
        op.current=id;done.current=false;
        fetcher.submit({submission_id:item.submission_id,
          source_revision:String(item.revision),operation_id:id,action},
          {method:"post",action:"/app/requests/archive"});
      }}>
      {pending?"Updating…":removed?"Restore request":"Move to Archive"}
    </button>
    {fetcher.data&&!fetcher.data.ok?
      <p role="alert">Archive change not confirmed. Refresh the request status before trying again.</p>:null}
  </div>;
}
function RequestCard({item,controlsEnabled,archiveEnabled,removed,onArchiveChange}:{
  item:InboxRecord;controlsEnabled:boolean;archiveEnabled:boolean;
  removed:boolean;onArchiveChange:()=>void;
}) {
  const statusTone=STATUS_TONE[item.customer_status]??"muted";
  type OrderModel=NonNullable<Parameters<typeof WorkOrderDetailsContent>[0]["model"]>;
  const orderDetails=useFetcher<OrderModel>();
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [editorHost,setEditorHost]=useState<HTMLDivElement|null>(null);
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
        <WorkRequestQuickActions record={item} enabled={controlsEnabled}
          direct editorHost={editorHost}/>
        <ArchiveControl item={item} removed={removed}
          enabled={archiveEnabled} onSaved={onArchiveChange}/>
      </div>
      <button type="button" className="jill-inbox__row-end"
        aria-label={(detailsOpen?"Hide":"Show")+" order details for request #"+
          requestShortId(item.submission_id)}
        aria-expanded={detailsOpen}
        aria-controls={"jill-inbox-details-"+requestShortId(item.submission_id)}
        onClick={toggleDetails}>
        <JillChevronDown/>
      </button>
      <div className="jill-inbox__editor-slot" ref={setEditorHost}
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
  const [view,setView]=useState<"active"|"archive"|"all">("active");
  const [status,setStatus]=useState("all");
  const [sort,setSort]=useState("recent");
  const archiveFetch=useFetcher<ArchiveModel>();
  const {search,searching,startSearch,loadMore,clearSearch}=useWorkRequestDetailSearch(data.records.length);
  const [archiveRefresh,setArchiveRefresh]=useState(0);
  // Soft-removal overlay is a separate, gated Owner+D1 read. If the feature
  // is off, status-based archives still work; no removed orders are guessed.
  useEffect(()=>{archiveFetch.load("/app/requests/archive");},
    [archiveRefresh]);
  const archiveReady=archiveFetch.data?.ok===true &&
    archiveFetch.data.enabled===true;
  const removedIds=useMemo(()=>archiveReady &&
    Array.isArray(archiveFetch.data?.removed_ids)
      ?archiveFetch.data.removed_ids:[],
    [archiveReady,archiveFetch.data]);
  const removedSet=useMemo(()=>new Set(removedIds),[removedIds]);
  const grouped=useMemo(()=>partitionWorkRequests(data.records,{removedIds}),
    [data.records,removedIds]);
  const selected=useMemo(()=>{
    if(view==="active")return (grouped.active as readonly InboxRecord[])
      .filter(row=>matchesWorkRequestFilter(row,focus,today));
    if(view==="archive")return grouped.archive;
    return data.records;
  },[view,grouped,data.records,focus,today]);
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
    (view==="all"||(view==="archive")===(row.status==="resolved"))&&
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
  const startFullSearch=()=>{
    if(query.trim().length<2||searching)return;
    clearFocus();setView("all");setStatus("all");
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
                    {(["active","archive","all"] as const).map(folder=>
                      <button type="button" key={folder}
                        aria-pressed={view===folder}
                        onClick={()=>{clearFocus();setView(folder);setStatus("all");}}>
                        {folder==="active"?"Active":folder==="archive"?"Archive":"All requests"}

                      </button>)}
                  </nav>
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
                          setStatus("all");clearSearch();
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
                          onChange={event=>{setQuery(event.target.value);clearSearch();}}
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
                      <select value={status} onChange={event=>setStatus(event.target.value)}>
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
                  {results.length
                    ? <div className="jill-inbox__table" aria-label="Request rows">
                        <div className="jill-inbox__columns" aria-hidden="true">
                          <span>Customer</span><span>Request</span>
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
                              onArchiveChange={()=>setArchiveRefresh(n=>n+1)}/>)}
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
