import {Suspense} from "react";
import {Link,Await,data as routeData,useLoaderData,useRouteLoaderData,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {loadWorkShopifyAdminRoute} from "../../../shopify-host/app-home-route.mjs";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {loadUnifiedContactSource} from "../work-contact-source.server";
import {contactClaimLabel,contactReasonLabel,contactStatusLabel,contactTicketPath,matchesContactWorkFilter,
  workNotificationPath,type ContactRow,type ContactSource} from "../work-contact-navigation";
import {loadVerifiedMerchantInbox} from "./app.requests-source.server";
import {readArchiveOverlay} from "../work-request-archive.server";
import {customerStatusLabel,dateLabel,requestShortId} from "../../../inbox-display.mjs";
import {partitionWorkRequests} from "../../../work-request-archive-model.mjs";
import {
  matchesWorkRequestFilter,sortWorkDashboardRequests,workPlanningDay,workRequestedDateState,
} from "../../../work-hq-home-priorities.mjs";
import {useWorkRequestIdentity,workRequestedItems} from "../components/WorkRequestIdentity";
import {useWorkNotifications} from "../components/WorkNotifications";
import "../visuals/styles/screens/hq-home.css";

const WORK_ADMIN="https://admin.shopify.com/store/jill-work";
const REQUESTS="/app/requests";

type RequestRow={
  submission_id:string;customer_status:string;internal_status:string;
  date_needed:string;submitted_at:string;updated_at:string;item_count:number;
  request_type?:"event";contact?:ContactRow;
};
export type WorkHomeSummary={state:string;rows?:RequestRow[];today?:string;detailEnabled?:boolean;contactSource?:ContactSource|null};
type HomeModel={state:string;description:string;role?:string;requestSummary:Promise<WorkHomeSummary|null>};

export async function loader(args:LoaderFunctionArgs) {
  const {request,context}=args,env=context.cloudflare.env;
  const response=await loadWorkShopifyAdminRoute({
    request,authenticate:{admin:()=>authenticateWorkAdminOnce({
      scope:context.cloudflare,authenticate:()=>workShopify(env).authenticate.admin(request),
    })},env,
  });
  const home=await response.json() as Omit<HomeModel,"requestSummary">;
  // Only Owner receives the bounded, PII-free row projection. Full details
  // remain on the separately authenticated exact-ID endpoint.
  const requestSummary=home.state==="staff_verified"&&home.role==="owner"
    ? (async()=>{
        const [result,contactSource]=await Promise.all([
          loadVerifiedMerchantInbox(args),loadUnifiedContactSource(args,false,true),
        ]);
        const model=await result.json() as {state:string;records:RequestRow[]};
        const removedIds=model.state==="ready"
          ?await readArchiveOverlay(args,model.records.map(row=>row.submission_id),{includeTrash:true})
          :null;
        if(model.state!=="ready"||removedIds===null)
          return {state:model.state==="ready"?"archive_unavailable":model.state,
            ...(contactSource?{contactSource,today:workPlanningDay()}:{})};
        const active=partitionWorkRequests(model.records,{removedIds}).active as readonly RequestRow[];
        const rows=active.map(({submission_id,customer_status,internal_status,date_needed,
          submitted_at,updated_at,item_count,request_type})=>({submission_id,customer_status,internal_status,
          date_needed,submitted_at,updated_at,item_count,request_type}));
        const detailEnabled=env.JILL_WORK_HOST_STAGE==="canary"&&
          (env as typeof env & {JILL_WORK_HQ_DETAIL_ENABLED?:string}).JILL_WORK_HQ_DETAIL_ENABLED==="true";
        return {state:"ready",rows,today:workPlanningDay(),detailEnabled,contactSource};
      })()
    : Promise.resolve(null);
  return routeData({...home,requestSummary},{status:response.status,headers:response.headers});
}

function requestPath(row:RequestRow){
  return row.contact?contactTicketPath(row.submission_id,"requests"):
    REQUESTS+"/"+encodeURIComponent(row.submission_id);
}

function RequestRowCells({row,today,detailEnabled}:{row:RequestRow;today:string;detailEnabled:boolean}){
  const {detail,loading}=useWorkRequestIdentity(detailEnabled&&!row.contact?row.submission_id:null);
  const dateState=workRequestedDateState(row,today);
  const items=workRequestedItems(detail);
  return <tr>
    <th scope="row"><Link to={requestPath(row)}>
      #{requestShortId(row.submission_id)}</Link></th>
    <td data-label="Customer">{row.contact?contactClaimLabel(row.contact):
      detail?.customer.name||(loading?"Loading…":"Name unavailable")}</td>
    <td data-label="Request">
      {row.contact?<><span className="jill-workspace__badge" data-status="contact">Contact Us</span>
        <span className="jill-hq__row-description">{contactReasonLabel(row.contact.reason)}</span></>:
        items||(row.request_type==="event"?"Event":row.item_count+" requested "+(row.item_count===1?"item":"items"))}
    </td>
    <td data-label="Requested date">{row.contact?"—":dateLabel(row.date_needed)}
      {dateState&&<span className="jill-hq__date-flag">{dateState==="past"?"Review date":"Within 7 days"}</span>}</td>
    <td data-label="Status"><span className="jill-workspace__badge" data-status={row.customer_status}>
      {row.contact?contactStatusLabel(row.contact.status):customerStatusLabel(row.customer_status)}</span></td>
    <td data-label="Activity"><time dateTime={row.updated_at}>{dateLabel(row.updated_at)}</time></td>
  </tr>;
}

const METRICS=[
  ["New requests","new","green"],["Current requests","all","plum"],
  ["In review","review","plum"],["Needs quote","quote","plum"],
  ["Needs attention","attention","amber"],["Requested in 7 days","upcoming","amber"],
] as const;

function RequestOverview({summary}:{summary:WorkHomeSummary|null}){
  const {feed,loading}=useWorkNotifications();
  const {unifiedContact=false}=useRouteLoaderData<{unifiedContact?:boolean}>("routes/app")??{};
  const orderReady=summary?.state==="ready";
  const contact=summary?.contactSource;
  const counts=contact?.state==="verified"?contact.counts:null;
  if(!summary?.today||(!orderReady&&!counts))
    return <p className="jill-hq__summary-state" role="status">Request counts are temporarily unavailable.</p>;
  const today=summary.today;
  const orders=summary.rows??[];
  const contactRows=(contact?.records??[]).filter(row=>matchesContactWorkFilter(row,"all")).map(row=>({
    submission_id:row.ticket_id,customer_status:row.status,internal_status:"none",
    date_needed:"",submitted_at:new Date(row.created_at_ms).toISOString(),
    updated_at:new Date(row.updated_at_ms).toISOString(),item_count:0,contact:row,
  }));
  const rows=[...orders,...contactRows];
  const active=sortWorkDashboardRequests(rows,today) as RequestRow[];
  const upcoming=orders.filter(row=>matchesWorkRequestFilter(row,"upcoming",today));
  const newRows=rows.filter(row=>row.contact?matchesContactWorkFilter(row.contact,"new"):
    matchesWorkRequestFilter(row,"new",today)).sort((a,b)=>b.submitted_at.localeCompare(a.submitted_at));
  const recent=feed?.events.filter(event=>event.kind==="customer_reply"||
    (unifiedContact&&event.kind==="contact_reply")).slice(0,4);
  const countFor=(filter:string)=>{
    if(!orderReady||(!counts&&contact&&filter!=="quote"&&filter!=="upcoming"))return "Unavailable";
    const orderCount=orders.filter(row=>matchesWorkRequestFilter(row,filter,today)).length;
    if(!counts)return orderCount;
    return orderCount+({all:counts.active,new:counts.received,review:counts.reviewing,
      attention:counts.received+counts.reviewing}[filter]??0);
  };
  return <>
    {(!orderReady||(contact&&contact.state!=="verified"))&&
      <p className="jill-hq__summary-state" role="status">Some requests are temporarily unavailable.</p>}
    <div className="jill-hq__metrics" aria-label="Request overview">
      {METRICS.map(([label,filter,tone])=><Link key={filter} data-tone={tone}
        to={REQUESTS+"?focus="+filter}>
        <span>{label}</span><strong>{countFor(filter)}</strong>
      </Link>)}
      <Link to="/app/messages" data-tone="blue">
        <span>Unread messages</span><strong>{feed?.unread_messages??(loading?"Checking…":"Unavailable")}</strong>
      </Link>
    </div>
    <div className="jill-hq__dashboard">
      <section className="jill-hq__panel" aria-labelledby="hq-current">
        <header className="jill-hq__section-heading">
          <h2 id="hq-current">Current requests</h2>
          <Link className="jill-button jill-button--quiet" to={REQUESTS+"?focus=all"}>View requests</Link>
        </header>
        {active.length===0?<p className="jill-hq__muted">No active requests in the current feed.</p>:
          <table className="jill-hq__table" aria-label="Priority requests">
            <thead><tr>{["Request ID","Customer","Request","Requested date","Status","Last activity"].map(label=>
              <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{active.slice(0,5).map(row=><RequestRowCells key={row.submission_id}
              row={row} today={today} detailEnabled={summary.detailEnabled===true}/>)}</tbody>
          </table>}

      </section>
      <aside className="jill-hq__rail" aria-label="Request planning and messages">
        <RequestSection label="Upcoming requested dates" rows={upcoming} filter="upcoming"
          empty="No requested dates in the next seven days." note="Requested dates are for planning. Confirmed bookings are tracked separately."/>
        <RequestSection label="New requests" rows={newRows} count={countFor("new")} filter="new"
          empty="No requests awaiting initial review."/>
        <section className="jill-hq__panel">
          <header className="jill-hq__section-heading"><h2>Recent messages</h2>
            <Link to="/app/messages" className="jill-button jill-button--quiet">Open inbox</Link></header>
          {recent?.length?<ul className="jill-hq__mini-list">
            {recent.map(event=><li key={event.event_key}>
              <Link to={workNotificationPath(event,unifiedContact)}>
                {event.request_type==="contact"?"Contact Us":event.request_type==="event"?"Event":"Custom Order"}
                {" "}#{requestShortId(event.submission_id)}{!event.read&&" · Unread"}
              </Link>
              <time dateTime={event.occurred_at}>{dateLabel(event.occurred_at)}</time>
            </li>)}
          </ul>:<p className="jill-hq__muted" role="status">
            {feed?"No recent customer replies.":loading?"Checking for recent messages…":"Recent messages are unavailable."}
          </p>}
        </section>
      </aside>
    </div>
  </>;
}

function RequestSection({label,rows,count=rows.length,filter,empty,note}:{
  label:string;rows:RequestRow[];count?:number|string;filter:string;empty:string;note?:string;
}){
  return <details open className="jill-hq__panel jill-hq__section-fold">
    <summary>{label} <span className="jill-workspace__badge">{count}</span></summary>
    {note&&<p className="jill-hq__muted">{note}</p>}
    {rows.length===0?<p className="jill-hq__muted">{empty}</p>:
      <ul className="jill-hq__mini-list">{rows.slice(0,4).map(row=><li key={row.submission_id}>
        <Link to={requestPath(row)}>{row.contact&&"Contact Us "}#{requestShortId(row.submission_id)}</Link>
        <span>{filter==="upcoming"?dateLabel(row.date_needed):dateLabel(row.submitted_at)}</span>
      </li>)}</ul>}
    {typeof count==="number"&&count>4&&<Link to={REQUESTS+"?focus="+filter}>View all {count}</Link>}
  </details>;
}

export default function JillHQ(){
  const data=useLoaderData() as HomeModel;
  const verified=data.state==="staff_verified";
  const owner=verified&&data.role==="owner";
  return <main className="jill-hq" aria-label="JILL HQ WORK merchant home">
    <header className="jill-hq__header"><div>
      <h1>JILL HQ</h1><p>Requests and messages</p>
    </div>{verified&&<span className="jill-workspace__badge" data-status="received">
      Merchant access verified</span>}</header>
    {data.state==="merchant_setup_required"&&<Link to="/app/setup-owner" className="jill-button">Set up Owner access</Link>}
    {owner&&<Suspense fallback={<p className="jill-hq__summary-state" role="status">Loading request overview…</p>}>
      <Await resolve={data.requestSummary} errorElement={<p className="jill-hq__summary-state" role="status">
        Request counts are temporarily unavailable.</p>}>
        {summary=><RequestOverview summary={summary}/>}
      </Await>
    </Suspense>}
    {verified?<section className="jill-hq__panel jill-hq__shortcuts" aria-labelledby="hq-work-heading">
      <h2 id="hq-work-heading">Store shortcuts</h2>
      {owner&&<Link to="/app/catalog" className="jill-button jill-button--quiet">Catalog</Link>}
      {["customers","products","collections","orders"].map(path=>
        <a key={path} className="jill-button jill-button--quiet" href={WORK_ADMIN+"/"+path} target="_top">
          {path[0].toUpperCase()+path.slice(1)} ↗</a>)}
      {owner?<Link to="/app/access" className="jill-button jill-button--quiet">Settings</Link>:
        <span className="jill-hq__muted">Settings are managed by the store owner.</span>}
    </section>:<section className="jill-hq__panel" role="status">
      <h2>Merchant access locked</h2><p>{data.description}</p>
    </section>}
  </main>;
}
