import {useEffect,useMemo,useRef,useState} from "react";
import {WorkContactPaging} from "../components/WorkContactPaging";
import {Link,useFetcher,useLoaderData,useRevalidator,useSearchParams,type ActionFunctionArgs,type LoaderFunctionArgs,type ShouldRevalidateFunctionArgs} from "react-router";
import {loadContactTicket,loadUnifiedContactSource,workContactUnifiedEnabled} from "../work-contact-source.server";
import {CONTACT_REQUEST_STATUSES,contactReasonLabel,contactStatusLabel,matchesContactSearch,WORK_REQUEST_TYPES,
  type ContactRow,type ContactSource,type ContactTicket} from "../work-contact-navigation";
import {workShopify} from "../shopify.server";
import {handleWorkArchiveWrite,readWorkRequestManagementState}
  from "../../../work-request-archive-store.mjs";
import {readWorkGoogleQaMerchantList} from "../../../work-google-merchant-read.mjs";
import {loadVerifiedMerchantInbox} from "./app.requests-source.server";
import {readArchiveOverlay} from "../work-request-archive.server";
import {workRequestDetailSearchEnabled} from "./app.requests.search";
import {
  INBOX_FILTERS,customerStatusLabel,dateLabel,internalStatusLabel,relativeRequestActivity,
  requestShortId,selectInboxRecords,
} from "../../../inbox-display.mjs";
import {partitionWorkRequests} from "../../../work-request-archive-model.mjs";
import {workPlanningDay,workRequestedDateState} from "../../../work-hq-home-priorities.mjs";
import {reconcileOwnerRequestThread} from "../../../../../shared/work-conversation-inbox-policy.mjs";
import {WorkContactConversation,WorkContactConversationContext} from "../components/WorkContactConversation";
import {WorkMessageTimeline} from "../components/WorkMessageTimeline";
import {WorkMessageOrganization,type MessageOrganizationState} from "../components/WorkMessageOrganization";
import {WorkRequestQuickActions} from "../components/WorkRequestQuickActions";
import {useWorkRequestIdentity,workRequestedItems} from "../components/WorkRequestIdentity";
import {useWorkRequestDetailSearch} from "../components/useWorkRequestDetailSearch";
import {useWorkNotifications} from "../components/WorkNotifications";
import "../visuals/styles/screens/hq-messages.css";
import "../visuals/styles/shared/request-actions.css";

type RequestRecord={submission_id:string;revision:number;customer_status:string;internal_status:string;
  updated_at:string;submitted_at:string;date_needed:string;item_count:number;request_type?:"event"};
type Data={state:string;records:RequestRecord[];controlsEnabled?:boolean;conversationEnabled:boolean;
  organization:"disabled"|"ready"|"unavailable";
  organizationStates:{submission_id:string;is_removed:boolean;management_revision:number}[];
  contactSource?:ContactSource|null;contactTicket?:ContactTicket|null;removedIds:string[]|null;now:number;today:string;detailSearchEnabled:boolean};
type ArchiveAction="remove"|"restore";
type Operation={submission_id:string;source_revision:number;management_revision:number;
  operation_id:string;action:ArchiveAction};
type ArchiveResult={total_count?:number;committed_count?:number;
  results?:{operation_id:string;outcome:string}[]};
type ThreadResult={ok:boolean;code?:string;message_organization?:{
  state:"ready"|"unavailable";states?:MessageOrganizationState[];
};thread?:{
  submission_id:string;revision:number;status:string;updated_at:string;timeline_version:2;
  timeline:Array<{revision:number;kind:string;author:string;note:string;occurred_at:string;status:string}>;
}};

const PAGE_SIZE=8;
const REQUESTS="/app/requests";

export function shouldRevalidate({
  currentUrl,nextUrl,formMethod,formAction,defaultShouldRevalidate,
}:ShouldRevalidateFunctionArgs){
  if(currentUrl.href===nextUrl.href&&formAction&&
    new URL(formAction,currentUrl).pathname==="/app/notifications")
    return false;
  // The selection only changes which authorized row's detail and thread load.
  // A refresh, submission or other query change keeps normal revalidation.
  if(formMethod||formAction||currentUrl.pathname!==nextUrl.pathname)
    return defaultShouldRevalidate;
  const current=new URLSearchParams(currentUrl.search);
  const next=new URLSearchParams(nextUrl.search);
  if(current.get("submission_id")===next.get("submission_id"))
    return defaultShouldRevalidate;
  current.delete("submission_id");
  next.delete("submission_id");
  return current.toString()===next.toString()?false:defaultShouldRevalidate;
}

function organizationEnabled(env:{JILL_WORK_HOST_STAGE?:string;
  JILL_WORK_CONVERSATION_ENABLED?:string;JILL_WORK_HQ_CONVERSATION_ARCHIVE_ENABLED?:string}){
  return env.JILL_WORK_HOST_STAGE==="canary"&&
    env.JILL_WORK_CONVERSATION_ENABLED==="true"&&
    env.JILL_WORK_HQ_CONVERSATION_ARCHIVE_ENABLED==="true";
}
type OrganizationEnv={JILL_WORK_HQ_CONVERSATION_ARCHIVE_ENABLED?:string};

export async function loader(args:LoaderFunctionArgs){
  const requestedContact=new URL(args.request.url).searchParams.get("contact_ticket_id");
  const [response,contactSource,contactTicket]=await Promise.all([
    loadVerifiedMerchantInbox(args),loadUnifiedContactSource(args,true),
    requestedContact&&workContactUnifiedEnabled(args.context.cloudflare.env)?
      loadContactTicket({...args,params:{ticketId:requestedContact}},true)
        .then(async result=>await result.json() as ContactTicket):null,
  ]);
  const model=await response.json() as Data;
  const conversationEnabled=model.state==="ready"&&
    args.context.cloudflare.env.JILL_WORK_CONVERSATION_ENABLED==="true";
  const removedIds=model.state==="ready"
    ?await readArchiveOverlay(args,model.records.map(row=>row.submission_id))
    :null;
  const detailSearchEnabled=model.state==="ready"&&workRequestDetailSearchEnabled(args.context.cloudflare.env);
  const env=args.context.cloudflare.env as typeof args.context.cloudflare.env & OrganizationEnv;
  let organization:Data["organization"]="disabled";
  let organizationStates:Data["organizationStates"]=[];
  if(conversationEnabled&&organizationEnabled(env)){
    try{
      organizationStates=await readWorkRequestManagementState({
        db:env.JILL_ORDER_DESK_WORK_DB,conversation:true,
        submissionIds:model.records.map(record=>record.submission_id),
      });
      organization="ready";
    }catch{organization="unavailable";}
  }
  const now=Date.now();
  return Response.json({...model,organization,organizationStates,contactSource,contactTicket,conversationEnabled,detailSearchEnabled,removedIds,now,today:workPlanningDay(new Date(now))},{
    status:response.status,headers:response.headers,
  });
}

export async function action({request,context}:ActionFunctionArgs){
  const env=context.cloudflare.env as typeof context.cloudflare.env & OrganizationEnv;
  return handleWorkArchiveWrite({
    request,enabled:organizationEnabled(env),conversation:true,
    authenticate:workShopify(env).authenticate,db:env.JILL_ORDER_DESK_WORK_DB,
    readFreshList:()=>readWorkGoogleQaMerchantList({secret:env.JILL_HQ_MERCHANT_READ_SECRET}),
  });
}
export default function WorkMessages(){
  const data=useLoaderData<typeof loader>() as Data;
  const {feed,loading:notificationsLoading,markRead}=useWorkNotifications();
  const acknowledgedThread=useRef("");
  const threadRead=useFetcher<ThreadResult>();
  const revalidator=useRevalidator();
  const archiveWrite=useFetcher<ArchiveResult>();
  const [searchParams,setSearchParams]=useSearchParams();
  const contact=data.contactSource;
  const type=searchParams.get("type")??"all";
  const [query,setQuery]=useState("");
  const [status,setStatus]=useState("all");
  const [folder,setFolder]=useState("all");
  const [checkedIds,setCheckedIds]=useState<Set<string>>(()=>new Set());
  const [pending,setPending]=useState<Operation[]>([]);
  const [notice,setNotice]=useState("");
  const handled=useRef<ArchiveResult|undefined>(undefined);
  const pageSelection=useRef<HTMLInputElement>(null);
  const canOrganize=data.organization==="ready";
  const organizationById=useMemo(()=>new Map(
    (data.organizationStates??[]).map(row=>[row.submission_id,row])),
    [data.organizationStates]);

  const [dateFilter,setDateFilter]=useState("all");
  const [sort,setSort]=useState("activity");
  const [page,setPage]=useState(0);
  const threadListHeading=useRef<HTMLHeadingElement>(null);
  const conversationHeading=useRef<HTMLHeadingElement>(null);
  const moveFocus=useRef(false);
  const records=useMemo(()=>data.state==="ready"?data.records:[],[data]);
  const {search,searching,startSearch,loadMore,clearSearch}=useWorkRequestDetailSearch(records.length);
  const groups=useMemo(()=>data.removedIds===null?null:
    partitionWorkRequests(records,{removedIds:data.removedIds}),[records,data.removedIds]);
  const active=groups?.active as readonly RequestRecord[]|undefined;
  const folders=[
    {id:"all",label:"All messages",rows:records},
    {id:"new",label:"New requests",rows:active?.filter(item=>item.customer_status==="received")},
    {id:"current",label:"Current requests",rows:active},
    {id:"waiting",label:"Waiting on customer",rows:active?.filter(item=>item.internal_status==="waiting_customer")},
    {id:"archive",label:"Archived requests",rows:groups?.archive as readonly RequestRecord[]|undefined},
    ...(canOrganize?[{id:"conversation_archive",label:"Archived conversations",rows:records}]:[]),
  ];
  const eligibleContacts=(contact?.records??[]).filter(row=>
    row.customer_owner_verified&&row.customer_reply_enabled);
  const contactFolderMatch=(row:ContactRow,id:string)=>id==="all"||(id==="new"&&row.status==="received")||
    (id==="current"&&row.status!=="resolved")||(id==="waiting"&&row.status==="waiting_customer")||
    (id==="archive"&&row.status==="resolved");
  const selectedFolder=folders.find(item=>item.id===folder)??folders[0];
  // Outside exact-ID reads the authorized list carries no names or message bodies.
  const requestedId=searchParams.get("submission_id");
  const requestedContact=searchParams.get("contact_ticket_id");
  const contactTicket=data.contactTicket?.ok===true&&data.contactTicket.can_post_message===true&&
    data.contactTicket.detail?.ticket_id===requestedContact?data.contactTicket.detail:null;
  const record=requestedContact?null:records.find(item=>item.submission_id===requestedId)??null;
  const selected=record?.submission_id??null;
  const {detail,loading:detailLoading}=useWorkRequestIdentity(selected);
  const name=detail?.customer.name?.trim()||null;
  const thread=record&&threadRead.data?.ok===true&&
    threadRead.data.thread?.submission_id===record.submission_id?threadRead.data.thread:null;
  const canRead=data.conversationEnabled===true;
  const threadSync=canRead&&record?reconcileOwnerRequestThread({authorizedRequest:record,thread}):null;
  const conversation=threadSync?.state==="verified"?threadSync.conversation:null;
  const threadRevision=conversation&&thread?.revision;
  useEffect(()=>{
    if(!selected||!threadRevision||!feed){acknowledgedThread.current="";return;}
    const keys=feed.events.filter(event=>!event.read&&event.kind==="customer_reply"&&
      event.submission_id===selected&&event.revision<=threadRevision).map(event=>event.event_key);
    const batch=keys.join("|");
    if(batch===acknowledgedThread.current)return;
    acknowledgedThread.current=batch;
    markRead(keys);
  },[feed,markRead,selected,threadRevision]);
  const preview=conversation?.last_message?.note;
  const writesReady=data.controlsEnabled===true;
  const replyReady=writesReady&&conversation!==null&&thread?.revision===record?.revision;
  const statusLabels=type==="contact"?CONTACT_REQUEST_STATUSES:INBOX_FILTERS.filter(([value])=>value!=="all");
  const q=query.trim().toLocaleLowerCase();
  const detailSearch=data.detailSearchEnabled&&search?.query===query.trim()?search:null;
  const matchingDetails=new Set(detailSearch?.matches);
  const filtered=selectInboxRecords([...(selectedFolder.rows??[])],{status,sort}).filter((item:RequestRecord)=>{
    if(canOrganize&&Boolean(organizationById.get(item.submission_id)?.is_removed)!==(folder==="conversation_archive"))return false;
    if(type!=="all"&&type!==(item.request_type??"custom_order"))return false;
    if(dateFilter!=="all"&&workRequestedDateState(item,data.today)!==dateFilter)return false;
    if(!q)return true;
    return matchingDetails.has(item.submission_id)||item.submission_id.toLocaleLowerCase().includes(q)||
      customerStatusLabel(item.customer_status).toLocaleLowerCase().includes(q)||
      (item.submission_id===selected&&[name,...(conversation?.messages.map(message=>message.note)??[])]
        .some(value=>value?.toLocaleLowerCase().includes(q)));
  }) as RequestRecord[];
  if(sort==="activity")filtered.sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)||
    a.submission_id.localeCompare(b.submission_id));
  const contacts=eligibleContacts.filter(row=>
    (type==="all"||type==="contact")&&dateFilter==="all"&&
    (status==="all"||status===row.status)&&matchesContactSearch(row,q)&&
    contactFolderMatch(row,folder));
  const conversations=[
    ...filtered.map(item=>({kind:"request" as const,item})),
    ...contacts.map(item=>({kind:"contact" as const,item})),
  ];
  if(contacts.length&&sort!=="needed"){
    const sortDate=(entry:typeof conversations[number])=>entry.kind==="contact"
      ?sort==="activity"?entry.item.updated_at_ms:entry.item.created_at_ms
      :Date.parse(sort==="activity"?entry.item.updated_at:entry.item.submitted_at);
    conversations.sort((a,b)=>(sort==="oldest"?1:-1)*(sortDate(a)-sortDate(b)));
  }
  const lastPage=Math.max(0,Math.ceil(conversations.length/PAGE_SIZE)-1);
  const currentPage=Math.min(page,lastPage);
  const start=currentPage*PAGE_SIZE;
  const visible=conversations.slice(start,start+PAGE_SIZE);
  const visibleRequests=visible.flatMap(entry=>entry.kind==="request"?[entry.item]:[]);
  const checked=filtered.filter(row=>checkedIds.has(row.submission_id));
  const onPage=visibleRequests.filter(row=>checkedIds.has(row.submission_id)).length;
  const allChecked=visibleRequests.length>0&&onPage===visibleRequests.length;
  useEffect(()=>{
    if(pageSelection.current)pageSelection.current.indeterminate=onPage>0&&!allChecked;
  },[onPage,allChecked]);
  useEffect(()=>{setCheckedIds(new Set());},[folder,type,query,status,dateFilter]);
  const send=(operations:Operation[])=>{
    setPending(operations);
    setNotice("");
    archiveWrite.submit({operations},{method:"post",action:"/app/messages",encType:"application/json"});
  };
  const organize=(rows:RequestRecord[])=>{
    if(!canOrganize||pending.length||archiveWrite.state!=="idle"||!rows.length)return;
    const action:ArchiveAction=folder==="conversation_archive"?"restore":"remove";
    send(rows.map(row=>({
      submission_id:row.submission_id,source_revision:row.revision,
      management_revision:organizationById.get(row.submission_id)?.management_revision??0,
      operation_id:`jill:work:thread-archive:${action}:${crypto.randomUUID()}`,action,
    })));
  };
  useEffect(()=>{
    if(!pending.length||archiveWrite.state!=="idle"||!archiveWrite.data||handled.current===archiveWrite.data)return;
    handled.current=archiveWrite.data;
    const result=archiveWrite.data;
    const outcomes=new Map(result.results?.map(row=>[row.operation_id,row.outcome]));
    const unresolved=pending.filter(row=>{
      const outcome=outcomes.get(row.operation_id);
      return !outcome||outcome==="unconfirmed"||outcome==="source_unavailable";
    });
    const saved=pending.filter(row=>["committed","already_committed"].includes(outcomes.get(row.operation_id)??""));
    setPending(unresolved);
    setCheckedIds(old=>new Set([...old].filter(id=>!saved.some(row=>row.submission_id===id))));
    setNotice(`${saved.length} of ${pending.length} conversations updated.`+
      (unresolved.length?` Retry ${unresolved.length} unconfirmed operations.`:
        saved.length<pending.length?" Refresh the list and check the remaining selection.":""));
  },[archiveWrite.state,archiveWrite.data,pending]);

  const requestPath=selected?REQUESTS+"/"+encodeURIComponent(selected):null;
  const loadThread=(id:string)=>threadRead.load("/app/requests/thread?"+
    new URLSearchParams({submission_id:id}));
  useEffect(()=>{
    if(canRead&&selected)threadRead.load("/app/requests/thread?"+new URLSearchParams({submission_id:selected}));
  },[selected,record?.revision,canRead,threadRead.load]);
  useEffect(()=>{
    if(!moveFocus.current)return;
    moveFocus.current=false;
    if(window.matchMedia("(max-width:760px)").matches)
      (selected||requestedContact?conversationHeading:threadListHeading).current?.focus();
  },[selected,requestedContact]);
  const open=(id:string|null)=>{
    if(id===selected&&!requestedContact)return;
    moveFocus.current=true;
    setSearchParams(previous=>{
      const next=new URLSearchParams(previous);
      next.delete("contact_ticket_id");
      if(id)next.set("submission_id",id);
      else next.delete("submission_id");
      return next;
    });
  };
  const archived=record&&groups?.archive.some(item=>item.submission_id===record.submission_id);
  const pastOrUpcoming=record?workRequestedDateState(record,data.today):null;
  const locality=detail?.planning.address;
  const items=conversation?.messages.map(event=>({id:String(event.revision),author:event.author,
    text:event.note,at:event.occurred_at}))??[];

  return <main className="jill-messages" aria-label="Merchant messages inbox">
    {data.state!=="ready"&&<p className="jill-messages__notice" role="status">
      Your request inbox could not be verified.</p>}
    {contact&&contact.state!=="verified"&&<p className="jill-messages__notice" role="status">
      Contact Us conversations are temporarily unavailable.</p>}
    {(data.state==="ready"||contact?.state==="verified")&&<>
      {!canRead&&<p className="jill-messages__notice" role="status">
        Conversation history is unavailable in this WORK version. You can still browse verified requests.
      </p>}
      <div className="jill-messages__layout" data-selected={Boolean(record||requestedContact)}>
        <nav className="jill-messages__folders" aria-label="Message folders">
          <h1>Messages Inbox</h1>
          {folders.map(item=><button key={item.id} type="button" aria-pressed={folder===item.id}
            disabled={!item.rows&&!eligibleContacts.length} onClick={()=>{
              setFolder(item.id);setPage(0);
              if(requestedContact&&!eligibleContacts.some(row=>row.ticket_id===requestedContact&&contactFolderMatch(row,item.id))||
                selected&&!item.rows?.some(row=>row.submission_id===selected))open(null);
            }}>
            {item.label}{item.id!=="all"&&<span>{(item.rows?.length??0)+
              eligibleContacts.filter(row=>contactFolderMatch(row,item.id)).length}</span>}
          </button>)}
          <p className="jill-messages__hint">{feed?feed.unread_messages+" unread":
            notificationsLoading?"Checking unread messages…":"Unread count unavailable."}</p>
          {groups===null&&<p className="jill-messages__hint" role="status">Request folders are unavailable.</p>}
        </nav>

        <section className="jill-messages__threads" aria-labelledby="work-conversations">
          <h2 className="jill-messages__visually-hidden" id="work-conversations" tabIndex={-1} ref={threadListHeading}>Conversations</h2>
          <form className="jill-messages__filters" role="search" aria-label="Find request conversations"
            onSubmit={event=>{
              event.preventDefault();
              if(data.detailSearchEnabled&&type!=="contact"){setPage(0);startSearch(query);}
            }}>
            <label className="jill-messages__search">Search conversations
              <input type="search" value={query} maxLength={80}
                placeholder={type==="contact"?"Ticket ID, reason or status":data.detailSearchEnabled?"Request ID, status or customer":"Request ID or status"}
                onChange={event=>{setQuery(event.target.value);clearSearch();setPage(0);}}/>
            </label>
            {contact&&<label>Request type
              <select value={type} onChange={event=>{
                const value=event.target.value;
                setPage(0);setStatus("all");setDateFilter("all");clearSearch();
                setSearchParams(previous=>{
                  const next=new URLSearchParams(previous);
                  next.delete("submission_id");
                  next.delete("contact_ticket_id");
                  if(value==="all")next.delete("type");else next.set("type",value);
                  return next;
                });
              }}>
                {WORK_REQUEST_TYPES.map(([id,label])=><option key={id} value={id}>{label}</option>)}
              </select>
            </label>}
            <details className="jill-messages__more-filters">
              <summary>More filters{status!=="all"||sort!=="activity"||dateFilter!=="all"?" · Active":""}</summary>
              <div>
            <label>Status<select value={status} onChange={event=>{setStatus(event.target.value);setPage(0);}}>
              <option value="all">All statuses</option>
              {statusLabels.map(([id,label])=><option key={id} value={id}>{label}</option>)}
            </select></label>
            <label>Sort<select value={sort} onChange={event=>{setSort(event.target.value);setPage(0);}}>
              <option value="activity">Recent activity</option><option value="needed">Requested date</option>
              <option value="recent">Newest submitted</option><option value="oldest">Oldest submitted</option>
            </select></label>
            <label>Requested date<select value={dateFilter} disabled={type==="contact"}
              onChange={event=>{setDateFilter(event.target.value);setPage(0);}}>
              <option value="all">Any date</option><option value="upcoming">Next 7 days</option>
              <option value="past">Date passed</option>
            </select></label>
              </div>
            </details>
            {data.detailSearchEnabled&&type!=="contact"&&<button type="submit" disabled={query.trim().length<2||searching}>
              {searching?"Searching…":"Search details"}
            </button>}
          </form>
          {detailSearch&&<p className="jill-messages__hint" role="status">{detailSearch.error||
            `Searched ${detailSearch.scanned} of ${detailSearch.total} verified requests.`}</p>}
          {detailSearch&&detailSearch.next_cursor!==null&&!searching&&
            <button type="button" onClick={loadMore}>Search next 6 requests</button>}
          {data.organization==="unavailable"&&<p role="status">Conversation folders are unavailable.</p>}
          {canOrganize&&visibleRequests.length>0&&<div className="jill-messages__organization">
            <label><input type="checkbox" ref={pageSelection} checked={allChecked}
              onChange={event=>{
                const select=event.target.checked;
                setCheckedIds(current=>{
                  const next=new Set(current);
                  for(const row of visibleRequests)if(select)next.add(row.submission_id);else next.delete(row.submission_id);
                  return next;
                });
              }}/> Select page conversations</label>
            <span role="status">{checked.length} selected
              {checked.length>onPage?` · ${checked.length-onPage} on other pages`:""}</span>
            {filtered.length>visibleRequests.length&&checked.length<filtered.length&&
              <button type="button" disabled={pending.length>0}
                onClick={()=>setCheckedIds(new Set(filtered.map(row=>row.submission_id)))}>
                Select all {filtered.length} matching request conversations
              </button>}
            {checked.length>0&&<button type="button" disabled={pending.length>0}
              onClick={()=>setCheckedIds(new Set())}>Clear selection</button>}
            {checked.length>0&&<button type="button" disabled={pending.length>0}
              onClick={()=>organize(checked)}>{folder==="conversation_archive"?"Restore selected":"Archive selected"}</button>}
          </div>}
          {notice&&<p role="status">{notice}</p>}
          {pending.length>0&&archiveWrite.state==="idle"&&<button type="button" onClick={()=>send(pending)}>Retry original operations</button>}
          <div className="jill-messages__thread-list">
            {conversations.length===0?<p role="status">No matching conversations.</p>:visible.map(entry=>{
              if(entry.kind==="contact"){
                const ticket:ContactRow=entry.item;
                const updated=new Date(ticket.updated_at_ms).toISOString();
                const current=requestedContact===ticket.ticket_id;
                const target=new URLSearchParams(searchParams);
                target.delete("submission_id");
                target.set("contact_ticket_id",ticket.ticket_id);
                return <Link key={ticket.ticket_id} to={"?"+target.toString()}
                  onClick={()=>{moveFocus.current=true;}} aria-current={current?"true":undefined}
                  aria-controls="work-conversation-panel"
                  className={"jill-messages__thread"+(current?" jill-messages__thread--active":"")}>
                  <span className="jill-messages__thread-heading">
                    <strong>Request #{requestShortId(ticket.ticket_id)}</strong>
                    <time dateTime={updated}>{relativeRequestActivity(updated,data.now)}</time>
                  </span>
                  <small><span className="jill-workspace__badge" data-status="contact">Contact Us</span> {contactReasonLabel(ticket.reason)}</small>
                  <span className="jill-workspace__badge" data-status={ticket.status}>{contactStatusLabel(ticket.status)}</span>
                </Link>;
              }
              const item=entry.item;
              const current=selected===item.submission_id;
              const customer=current?name:null;
              return <div key={item.submission_id} className={canOrganize?"jill-messages__organization-row":undefined}>
                {canOrganize&&<input type="checkbox" aria-label={`Select conversation #${requestShortId(item.submission_id)}`}
                  checked={checkedIds.has(item.submission_id)} onChange={event=>{
                    const checked=event.target.checked;
                    setCheckedIds(old=>{const next=new Set(old);if(checked)next.add(item.submission_id);
                      else next.delete(item.submission_id);return next;});
                  }}/>}
                <button type="button" aria-current={current?"true":undefined} aria-controls="work-conversation-panel"
                className={"jill-messages__thread"+(current?" jill-messages__thread--active":"")}
                onClick={()=>open(item.submission_id)}>
                <span className="jill-messages__thread-heading">
                  <strong>{customer||`Request #${requestShortId(item.submission_id)}`}</strong>
                  <time dateTime={item.updated_at} title={dateLabel(item.updated_at,{includeTime:true})}>
                    {relativeRequestActivity(item.updated_at,data.now)}</time>
                </span>
                <small><span className="jill-workspace__badge" data-status="request-type">
                  {item.request_type==="event"?"Event":"Custom Order"}</span>
                  {customer&&" #"+requestShortId(item.submission_id)}</small>
                {current&&preview&&<span className="jill-messages__snippet">{preview}</span>}
                <span className="jill-workspace__badge" data-status={item.customer_status}>{customerStatusLabel(item.customer_status)}</span>
              </button>
              {canOrganize&&<button type="button" disabled={pending.length>0} onClick={()=>organize([item])}>
                {folder==="conversation_archive"?"Restore conversation":"Archive conversation"}</button>}
              </div>;
            })}
          </div>
          {conversations.length>0&&<div className="jill-messages__pagination">
            <span role="status">{start+1}–{start+visible.length} of {conversations.length}</span>
            {lastPage>0&&<div>
              <button type="button" disabled={currentPage===0} aria-label="Previous page" onClick={()=>setPage(currentPage-1)}>‹</button>
              <button type="button" disabled={currentPage===lastPage} aria-label="Next page" onClick={()=>setPage(currentPage+1)}>›</button>
            </div>}
          </div>}
          {(type==="all"||type==="contact")&&<WorkContactPaging source={contact}/>}
          <Link className="jill-messages__hint" to={REQUESTS}>Search full request details</Link>
        </section>

        <section id="work-conversation-panel" className="jill-messages__conversation" aria-labelledby="work-conversation">
          <button className="jill-messages__mobile-back" type="button" onClick={()=>open(null)}>← Conversations</button>
          <h2 className="jill-messages__visually-hidden" id="work-conversation" tabIndex={-1} ref={conversationHeading}>Conversation</h2>
          {requestedContact?(contactTicket&&data.contactTicket?<WorkContactConversation data={data.contactTicket} ticket={contactTicket}/>:
            <p className="jill-messages__placeholder" role="status">This private Contact Us ticket is unavailable or not authorized.</p>):
            !record?<p className="jill-messages__placeholder">Select a request to open its conversation.</p>:<>
            <header className="jill-messages__conversation-head">
              <span className="jill-messages__avatar" aria-hidden="true">
                {name?name.split(/\s+/).slice(0,2).map(part=>part[0].toUpperCase()).join(""):"CR"}</span>
              <div><h3>#{requestShortId(record.submission_id)}{name&&` · ${name}`}</h3>
                <p>Requested date {dateLabel(record.date_needed)}
                  {pastOrUpcoming&&<strong className="jill-messages__date"> · {pastOrUpcoming==="past"?"Date passed":"Within 7 days"}</strong>}
                </p></div>
              <span className="jill-workspace__badge" data-status={archived?"archived":record.customer_status}>
                {archived?"Archived":customerStatusLabel(record.customer_status)}</span>
            </header>
            {canRead&&<div className="jill-messages__conversation-tools">
              <button type="button" disabled={threadRead.state!=="idle"||revalidator.state!=="idle"} onClick={()=>{
                revalidator.revalidate();
                loadThread(record.submission_id);
              }}>
                {threadRead.state!=="idle"||revalidator.state!=="idle"?"Verifying…":"Refresh conversation"}
              </button>
            </div>}
            {!canRead?<p className="jill-messages__placeholder">Secure conversation history and replies are unavailable.</p>:
              !conversation?<p className="jill-messages__placeholder" role="status">
                {threadRead.state!=="idle"?"Verifying conversation…":threadSync?.state==="thread_snapshot_stale"
                  ?"The request has a newer revision. Refresh this conversation."
                  :"Conversation could not be verified. Use Refresh conversation to try again."}</p>:
                  threadRead.data?.message_organization?.state==="ready"&&thread?
                    <WorkMessageOrganization key={record.submission_id} items={items} name={name}
                      submissionId={record.submission_id} threadRevision={thread.revision}
                      states={threadRead.data.message_organization.states??[]}
                      onChanged={()=>loadThread(record.submission_id)}/>:
                    <>
                      {threadRead.data?.message_organization?.state==="unavailable"&&
                        <p role="status">Message folders could not be loaded. Showing the verified conversation.</p>}
                      <WorkMessageTimeline items={items} name={name}/>
                    </>}
            {canRead&&<div className="jill-messages__reply">
              <WorkRequestQuickActions key={record.submission_id} record={record} enabled={replyReady}
                unavailableReason={writesReady&&!replyReady?"Replies resume when the conversation and request have the same verified revision.":undefined}
                messageOnly onMessageCommitted={()=>loadThread(record.submission_id)}/>
            </div>}
          </>}
        </section>

        <aside className="jill-messages__context" aria-labelledby="work-context">
          <h2 id="work-context">Request details</h2>
          {contactTicket?<WorkContactConversationContext ticket={contactTicket}/>:
            !record?<p className="jill-messages__hint">Select a conversation to see its request.</p>:<>
            <section className="jill-messages__context-card">
              <h3>Customer details</h3>
              {detail?<dl>
                <div><dt>Name</dt><dd>{name||"Not provided"}</dd></div>
                {detail.customer.email&&<div><dt>Email</dt><dd>{detail.customer.email}</dd></div>}
                {detail.customer.phone&&<div><dt>Phone</dt><dd>{detail.customer.phone}</dd></div>}
                {locality?.city&&<div><dt>Location</dt><dd>{[locality.city,locality.state].filter(Boolean).join(", ")}</dd></div>}
              </dl>:<p className="jill-messages__hint" role="status">{detailLoading?"Verifying customer details…":"Customer details are unavailable."}</p>}
            </section>
            <section className="jill-messages__context-card">
              <h3>Request summary</h3>
              <p>{workRequestedItems(detail)||`${record.item_count} requested ${record.item_count===1?"item":"items"}`}</p>
              <dl>
                <div><dt>Requested date</dt><dd>{dateLabel(record.date_needed)}</dd></div>
                <div><dt>Workflow stage</dt><dd>{internalStatusLabel(record.internal_status)}</dd></div>
              </dl>
            </section>
            <section className="jill-messages__context-card">
              <h3>Request actions</h3>
              {requestPath&&<Link className="jill-button jill-button--quiet" to={requestPath}>Open request →</Link>}
              <p className="jill-messages__hint">
                {detail?.reference_ids?.length?
                  `${detail.reference_ids.length} request file ${detail.reference_ids.length===1?"reference":"references"}. `:""}
                Message attachments and secure previews are unavailable.
              </p>
            </section>
            <section className="jill-messages__context-card">
              <h3>Activity timeline</h3>
              <ol className="jill-messages__activity">
                {conversation?.messages.slice(-3).reverse().map(event=><li key={event.revision}>
                  <strong>{event.author==="customer"?"Customer reply":"JILL message recorded"}</strong>
                  <time dateTime={event.occurred_at}>{dateLabel(event.occurred_at,{includeTime:true})}</time>
                </li>)}
                <li><strong>Request submitted</strong><time dateTime={record.submitted_at}>
                  {dateLabel(record.submitted_at,{includeTime:true})}</time></li>
              </ol>
            </section>
          </>}
        </aside>
      </div>
    </>}
  </main>;
}
