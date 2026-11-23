import {Fragment,useEffect,useMemo,useRef,useState} from "react";
import {Link,useFetcher,useLoaderData,useRevalidator,useSearchParams,type LoaderFunctionArgs} from "react-router";
import {loadVerifiedMerchantInbox} from "./app.requests-source.server";
import {readArchiveOverlay} from "./app.requests.archive";
import {workRequestDetailSearchEnabled} from "./app.requests.search";
import {
  INBOX_FILTERS,customerStatusLabel,dateLabel,internalStatusLabel,relativeRequestActivity,
  requestShortId,selectInboxRecords,shortTimeLabel,
} from "../../../inbox-display.mjs";
import {partitionWorkRequests} from "../../../work-request-archive-model.mjs";
import {workPlanningDay,workRequestedDateState} from "../../../work-hq-home-priorities.mjs";
import {reconcileOwnerRequestThread} from "../../../../../shared/work-conversation-inbox-policy.mjs";
import {WorkRequestQuickActions} from "../components/WorkRequestQuickActions";
import {useWorkRequestIdentity,workRequestedItems} from "../components/WorkRequestIdentity";
import {useWorkRequestDetailSearch} from "../components/useWorkRequestDetailSearch";
import "../styles/hq-messages.css";
import "../styles/request-actions.css";

type RequestRecord={submission_id:string;revision:number;customer_status:string;internal_status:string;
  updated_at:string;submitted_at:string;date_needed:string;item_count:number};
type Data={state:string;records:RequestRecord[];controlsEnabled?:boolean;conversationEnabled:boolean;
  removedIds:string[]|null;now:number;today:string;detailSearchEnabled:boolean};
type ThreadResult={ok:boolean;code?:string;thread?:{
  submission_id:string;revision:number;status:string;updated_at:string;timeline_version:2;
  timeline:Array<{revision:number;kind:string;author:string;note:string;occurred_at:string;status:string}>;
}};

const PAGE_SIZE=8;
const REQUESTS="/app/requests";

export async function loader(args:LoaderFunctionArgs){
  const response=await loadVerifiedMerchantInbox(args);
  const model=await response.json() as Data;
  const conversationEnabled=model.state==="ready"&&
    args.context.cloudflare.env.JILL_WORK_CONVERSATION_ENABLED==="true";
  const removedIds=model.state==="ready"?await readArchiveOverlay(args):null;
  const detailSearchEnabled=model.state==="ready"&&workRequestDetailSearchEnabled(args.context.cloudflare.env);
  const now=Date.now();
  return Response.json({...model,conversationEnabled,detailSearchEnabled,removedIds,now,today:workPlanningDay(new Date(now))},{
    status:response.status,headers:response.headers,
  });
}

export default function WorkMessages(){
  const data=useLoaderData<typeof loader>() as Data;
  const threadRead=useFetcher<ThreadResult>();
  const revalidator=useRevalidator();
  const [searchParams,setSearchParams]=useSearchParams();
  const [query,setQuery]=useState("");
  const [status,setStatus]=useState("all");
  const [folder,setFolder]=useState("all");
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
    {id:"archive",label:"Archived",rows:groups?.archive as readonly RequestRecord[]|undefined},
  ];
  const selectedFolder=folders.find(item=>item.id===folder)??folders[0];
  // Outside exact-ID reads the authorized list carries no names or message bodies.
  const requestedId=searchParams.get("submission_id");
  const record=records.find(item=>item.submission_id===requestedId)??null;
  const selected=record?.submission_id??null;
  const {detail,loading:detailLoading}=useWorkRequestIdentity(selected);
  const name=detail?.customer.name?.trim()||null;
  const thread=record&&threadRead.data?.ok===true&&
    threadRead.data.thread?.submission_id===record.submission_id?threadRead.data.thread:null;
  const canRead=data.conversationEnabled===true;
  const threadSync=canRead&&record?reconcileOwnerRequestThread({authorizedRequest:record,thread}):null;
  const conversation=threadSync?.state==="verified"?threadSync.conversation:null;
  const preview=conversation?.last_message?.note;
  const writesReady=data.controlsEnabled===true;
  const replyReady=writesReady&&conversation!==null&&thread?.revision===record?.revision;
  const statusLabels=INBOX_FILTERS.filter(([value])=>value!=="all");
  const q=query.trim().toLocaleLowerCase();
  const detailSearch=data.detailSearchEnabled&&search?.query===query.trim()?search:null;
  const matchingDetails=new Set(detailSearch?.matches);
  const filtered=selectInboxRecords([...(selectedFolder.rows??[])],{status,sort}).filter((item:RequestRecord)=>{
    if(dateFilter!=="all"&&workRequestedDateState(item,data.today)!==dateFilter)return false;
    if(!q)return true;
    return matchingDetails.has(item.submission_id)||item.submission_id.toLocaleLowerCase().includes(q)||
      customerStatusLabel(item.customer_status).toLocaleLowerCase().includes(q)||
      (item.submission_id===selected&&[name,...(conversation?.messages.map(message=>message.note)??[])]
        .some(value=>value?.toLocaleLowerCase().includes(q)));
  }) as RequestRecord[];
  if(sort==="activity")filtered.sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)||
    a.submission_id.localeCompare(b.submission_id));
  const lastPage=Math.max(0,Math.ceil(filtered.length/PAGE_SIZE)-1);
  const currentPage=Math.min(page,lastPage);
  const start=currentPage*PAGE_SIZE;
  const visible=filtered.slice(start,start+PAGE_SIZE);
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
      (selected?conversationHeading:threadListHeading).current?.focus();
  },[selected]);
  const open=(id:string|null)=>{
    if(id===selected)return;
    moveFocus.current=true;
    setSearchParams(previous=>{
      const next=new URLSearchParams(previous);
      if(id)next.set("submission_id",id);
      else next.delete("submission_id");
      return next;
    });
  };
  const archived=record&&groups?.archive.some(item=>item.submission_id===record.submission_id);
  const pastOrUpcoming=record?workRequestedDateState(record,data.today):null;
  const locality=detail?.planning.address;
  const dateGroups=new Map<string,NonNullable<typeof conversation>["messages"][number][]>();
  for(const event of conversation?.messages??[]){
    const day=workPlanningDay(new Date(event.occurred_at));
    const entries=dateGroups.get(day)??[];
    entries.push(event);
    dateGroups.set(day,entries);
  }

  return <main className="jill-messages" aria-label="Merchant custom order inbox">
    {data.state!=="ready"?<p className="jill-messages__notice" role="status">
      Your request inbox could not be verified.</p>:<>
      {!canRead&&<p className="jill-messages__notice" role="status">
        Conversation history is unavailable in this WORK version. You can still browse verified requests.
      </p>}
      <div className="jill-messages__layout" data-selected={Boolean(record)}>
        <nav className="jill-messages__folders" aria-label="Message folders">
          <h1>Messages Inbox</h1>
          {folders.map(item=><button key={item.id} type="button" aria-pressed={folder===item.id}
            disabled={!item.rows} onClick={()=>{setFolder(item.id);setPage(0);if(item.rows&&!item.rows.some(row=>row.submission_id===selected))open(null);}}>
            {item.label}{item.id!=="all"&&item.rows&&<span>{item.rows.length}</span>}
          </button>)}
          <p className="jill-messages__hint">Unread counts are unavailable.</p>
          {groups===null&&<p className="jill-messages__hint" role="status">Request folders are unavailable.</p>}
        </nav>

        <section className="jill-messages__threads" aria-labelledby="work-conversations">
          <h2 id="work-conversations" tabIndex={-1} ref={threadListHeading}>Conversations</h2>
          <form className="jill-messages__filters" role="search" aria-label="Find request conversations"
            onSubmit={event=>{
              event.preventDefault();
              if(data.detailSearchEnabled){setPage(0);startSearch(query);}
            }}>
            <label className="jill-messages__search">Search conversations
              <input type="search" value={query} maxLength={80}
                placeholder={data.detailSearchEnabled?"Request ID, status or customer":"Request ID or status"}
                onChange={event=>{setQuery(event.target.value);clearSearch();setPage(0);}}/>
            </label>
            <label>Status<select value={status} onChange={event=>{setStatus(event.target.value);setPage(0);}}>
              <option value="all">All statuses</option>
              {statusLabels.map(([id,label])=><option key={id} value={id}>{label}</option>)}
            </select></label>
            <label>Sort<select value={sort} onChange={event=>{setSort(event.target.value);setPage(0);}}>
              <option value="activity">Recent activity</option><option value="needed">Requested date</option>
              <option value="recent">Newest submitted</option><option value="oldest">Oldest submitted</option>
            </select></label>
            <label>Requested date<select value={dateFilter}
              onChange={event=>{setDateFilter(event.target.value);setPage(0);}}>
              <option value="all">Any date</option><option value="upcoming">Next 7 days</option>
              <option value="past">Date passed</option>
            </select></label>
            {data.detailSearchEnabled&&<button type="submit" disabled={query.trim().length<2||searching}>
              {searching?"Searching…":"Search details"}
            </button>}
          </form>
          {detailSearch&&<p className="jill-messages__hint" role="status">{detailSearch.error||
            `Searched ${detailSearch.scanned} of ${detailSearch.total} verified requests.`}</p>}
          {detailSearch&&detailSearch.next_cursor!==null&&!searching&&
            <button type="button" onClick={loadMore}>Search next 6 requests</button>}
          <div className="jill-messages__thread-list">
            {filtered.length===0?<p role="status">No matching requests.</p>:visible.map(item=>{
              const current=selected===item.submission_id;
              const customer=current?name:null;
              return <button type="button" key={item.submission_id} aria-current={current?"true":undefined} aria-controls="work-conversation-panel"
                className={"jill-messages__thread"+(current?" jill-messages__thread--active":"")}
                onClick={()=>open(item.submission_id)}>
                <span className="jill-messages__thread-heading">
                  <strong>{customer||`Request #${requestShortId(item.submission_id)}`}</strong>
                  <time dateTime={item.updated_at} title={dateLabel(item.updated_at,{includeTime:true})}>
                    {relativeRequestActivity(item.updated_at,data.now)}</time>
                </span>
                {customer&&<small>#{requestShortId(item.submission_id)}</small>}
                {current&&preview&&<span className="jill-messages__snippet">{preview}</span>}
                <span className="jill-workspace__badge" data-status={item.customer_status}>{customerStatusLabel(item.customer_status)}</span>
              </button>;
            })}
          </div>
          {filtered.length>0&&<div className="jill-messages__pagination">
            <span role="status">{start+1}–{start+visible.length} of {filtered.length}</span>
            {lastPage>0&&<div>
              <button type="button" disabled={currentPage===0} aria-label="Previous page" onClick={()=>setPage(currentPage-1)}>‹</button>
              <button type="button" disabled={currentPage===lastPage} aria-label="Next page" onClick={()=>setPage(currentPage+1)}>›</button>
            </div>}
          </div>}
          <Link className="jill-messages__hint" to={REQUESTS}>Search full request details</Link>
        </section>

        <section id="work-conversation-panel" className="jill-messages__conversation" aria-labelledby="work-conversation">
          <button className="jill-messages__mobile-back" type="button" onClick={()=>open(null)}>← Conversations</button>
          <h2 id="work-conversation" tabIndex={-1} ref={conversationHeading}>Conversation</h2>
          {!record?<p className="jill-messages__placeholder">Select a request to open its conversation.</p>:<>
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
                  :"Conversation could not be verified. Use Refresh conversation to try again."}</p>:<>
                {dateGroups.size===0&&<p className="jill-messages__placeholder">No verified messages in this conversation.</p>}
                <ol className="jill-messages__timeline">{[...dateGroups].map(([day,events])=>
                  <Fragment key={day}>
                    <li className="jill-messages__day"><time dateTime={day}>{dateLabel(day)}</time></li>
                    {events.map(event=><li key={event.revision} className="jill-messages__bubble"
                      data-author={event.author==="customer"?"customer":"jill"}>
                      <div><strong>{event.author==="customer"?name||"Customer":"JILL"}</strong>
                        <time dateTime={event.occurred_at} title={dateLabel(event.occurred_at,{includeTime:true})}>
                          {shortTimeLabel(event.occurred_at)}</time></div>
                      <p>{event.note}</p>
                    </li>)}
                  </Fragment>)}</ol>
              </>}
            {canRead&&<div className="jill-messages__reply">
              <WorkRequestQuickActions key={record.submission_id} record={record} enabled={replyReady}
                unavailableReason={writesReady&&!replyReady?"Replies resume when the conversation and request have the same verified revision.":undefined}
                messageOnly onMessageCommitted={()=>loadThread(record.submission_id)}/>
            </div>}
          </>}
        </section>

        <aside className="jill-messages__context" aria-labelledby="work-context">
          <h2 id="work-context">Request context</h2>
          {!record?<p className="jill-messages__hint">Select a conversation to see its request.</p>:<>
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
