import {Suspense} from "react";
import {Link,Await,data as routeData,useLoaderData,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {loadWorkShopifyAdminRoute} from "../../../shopify-host/app-home-route.mjs";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {loadVerifiedMerchantInbox} from "./app.requests-source.server";
import {readArchiveOverlay} from "./app.requests.archive";
import {customerStatusLabel,dateLabel,requestShortId} from "../../../inbox-display.mjs";
import {partitionWorkRequests} from "../../../work-request-archive-model.mjs";
import {
  matchesWorkRequestFilter,sortWorkDashboardRequests,workPlanningDay,workRequestedDateState,
} from "../../../work-hq-home-priorities.mjs";
import {useWorkRequestIdentity,workRequestedItems} from "../components/WorkRequestIdentity";
import "../styles/hq-home.css";

const WORK_ADMIN="https://admin.shopify.com/store/jill-work";
const REQUESTS="/app/requests";

type RequestRow={
  submission_id:string;customer_status:string;internal_status:string;
  date_needed:string;submitted_at:string;updated_at:string;item_count:number;
};
export type WorkHomeSummary={state:string;rows?:RequestRow[];today?:string;detailEnabled?:boolean};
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
        const result=await loadVerifiedMerchantInbox(args);
        const model=await result.json() as {state:string;records:RequestRow[]};
        if(model.state!=="ready")return {state:model.state};
        const removedIds=await readArchiveOverlay(args);
        if(removedIds===null)return {state:"archive_unavailable"};
        const active=partitionWorkRequests(model.records,{removedIds}).active as readonly RequestRow[];
        const rows=active.map(({submission_id,customer_status,internal_status,date_needed,
          submitted_at,updated_at,item_count})=>({submission_id,customer_status,internal_status,
          date_needed,submitted_at,updated_at,item_count}));
        const detailEnabled=env.JILL_WORK_HOST_STAGE==="canary"&&
          (env as typeof env & {JILL_WORK_HQ_DETAIL_ENABLED?:string}).JILL_WORK_HQ_DETAIL_ENABLED==="true";
        return {state:"ready",rows,today:workPlanningDay(),detailEnabled};
      })()
    : Promise.resolve(null);
  return routeData({...home,requestSummary},{status:response.status,headers:response.headers});
}

function RequestRowCells({row,today,detailEnabled}:{row:RequestRow;today:string;detailEnabled:boolean}){
  const {detail,loading}=useWorkRequestIdentity(detailEnabled?row.submission_id:null);
  const dateState=workRequestedDateState(row,today);
  const items=workRequestedItems(detail);
  return <tr>
    <th scope="row"><Link to={REQUESTS+"/"+encodeURIComponent(row.submission_id)}>
      #{requestShortId(row.submission_id)}</Link></th>
    <td data-label="Customer">{detail?.customer.name|| (loading?"Loading…":"Name unavailable")}</td>
    <td data-label="Request">{items||`${row.item_count} requested ${row.item_count===1?"item":"items"}`}</td>
    <td data-label="Requested date">{dateLabel(row.date_needed)}
      {dateState&&<span className="jill-hq__date-flag">{dateState==="past"?"Review date":"Within 7 days"}</span>}</td>
    <td data-label="Status"><span className="jill-workspace__badge" data-status={row.customer_status}>
      {customerStatusLabel(row.customer_status)}</span></td>
    <td data-label="Activity"><time dateTime={row.updated_at}>{dateLabel(row.updated_at,{includeTime:true})}</time></td>
  </tr>;
}

const METRICS=[
  ["New requests","new","green"],["Current requests","all","plum"],
  ["In review","review","plum"],["Needs quote","quote","plum"],
  ["Needs attention","attention","amber"],["Requested in 7 days","upcoming","amber"],
] as const;

function RequestOverview({summary}:{summary:WorkHomeSummary|null}){
  if(summary?.state!=="ready"||!summary.rows||!summary.today)
    return <p className="jill-hq__summary-state" role="status">Request counts are temporarily unavailable.</p>;
  const {rows,today}=summary;
  const active=sortWorkDashboardRequests(rows,today);
  const upcoming=active.filter(row=>matchesWorkRequestFilter(row,"upcoming",today));
  const newRows=rows.filter(row=>matchesWorkRequestFilter(row,"new",today))
    .sort((a,b)=>b.submitted_at.localeCompare(a.submitted_at));
  return <>
    <div className="jill-hq__metrics" aria-label="Request overview">
      {METRICS.map(([label,filter,tone])=><Link key={filter} data-tone={tone}
        to={REQUESTS+"?focus="+filter}>
        <span>{label}</span><strong>{rows.filter(row=>matchesWorkRequestFilter(row,filter,today)).length}</strong>
      </Link>)}
      <Link to="/app/messages" data-tone="blue">
        <span>Unread messages</span><strong className="jill-hq__unknown">Unavailable</strong>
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
        <p className="jill-hq__source-note">
          The request feed provides no freshness timestamp. Totals cover the requests in this feed.
        </p>
      </section>
      <aside className="jill-hq__rail" aria-label="Request planning and messages">
        <RequestSection label="Upcoming requested dates" rows={upcoming} filter="upcoming"
          empty="No requested dates in the next seven days." note="Requested dates are for planning. Confirmed bookings are tracked separately."/>
        <RequestSection label="New requests" rows={newRows} filter="new"
          empty="No requests awaiting initial review."/>
        <section className="jill-hq__panel">
          <header className="jill-hq__section-heading"><h2>Recent messages</h2>
            <Link to="/app/messages" className="jill-button jill-button--quiet">Open inbox</Link></header>
          <p className="jill-hq__muted">Open a conversation to check its messages. The request feed has no message previews or unread counts.</p>
        </section>
      </aside>
    </div>
  </>;
}

function RequestSection({label,rows,filter,empty,note}:{
  label:string;rows:RequestRow[];filter:string;empty:string;note?:string;
}){
  return <details open className="jill-hq__panel jill-hq__section-fold">
    <summary>{label} <span className="jill-workspace__badge">{rows.length}</span></summary>
    {note&&<p className="jill-hq__muted">{note}</p>}
    {rows.length===0?<p className="jill-hq__muted">{empty}</p>:
      <ul className="jill-hq__mini-list">{rows.slice(0,4).map(row=><li key={row.submission_id}>
        <Link to={REQUESTS+"/"+encodeURIComponent(row.submission_id)}>#{requestShortId(row.submission_id)}</Link>
        <span>{filter==="upcoming"?dateLabel(row.date_needed):dateLabel(row.submitted_at,{includeTime:true})}</span>
      </li>)}</ul>}
    {rows.length>4&&<Link to={REQUESTS+"?focus="+filter}>View all {rows.length}</Link>}
  </details>;
}

export default function JillHQ(){
  const data=useLoaderData() as HomeModel;
  const verified=data.state==="staff_verified";
  const owner=verified&&data.role==="owner";
  return <main className="jill-hq" aria-label="JILL HQ WORK merchant home">
    <header className="jill-hq__header"><div>
      <h1>JILL HQ</h1><p>Custom request dashboard</p>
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
