import {Suspense,useRef,useState} from "react";
import {Await,Link,useFetcher} from "react-router";
import type {WorkHomeSummary} from "../routes/app.index";
import {dateLabel,requestShortId} from "../../../inbox-display.mjs";
import {workRequestedDateState} from "../../../work-hq-home-priorities.mjs";

function workAlerts(summary:WorkHomeSummary|null){
  if(summary?.state!=="ready"||!summary.rows||!summary.today)return null;
  const today=summary.today;
  const alerts=summary.rows.flatMap(row=>{
    const due=workRequestedDateState(row,today);
    return [
      ...(row.customer_status==="received"&&Number.isFinite(Date.parse(row.submitted_at))?[{
        id:row.submission_id+":submitted",request:row.submission_id,label:"New request",
        date:row.submitted_at,includeTime:true,past:false,
      }]:[]),
      ...(due?[{id:row.submission_id+":date:"+row.date_needed+":"+due,request:row.submission_id,
        label:due==="past"?"Requested date passed":"Upcoming requested date",
        date:row.date_needed,includeTime:false,past:due==="past"}]:[]),
    ];
  }).sort((a,b)=>Number(b.past)-Number(a.past)||
    (a.includeTime===b.includeTime?(a.includeTime?b.date.localeCompare(a.date):a.date.localeCompare(b.date)):
      Number(a.includeTime)-Number(b.includeTime))||a.id.localeCompare(b.id));
  return [...new Map(alerts.map(alert=>[alert.id,alert])).values()];
}

export function WorkNotifications(){
  const reader=useFetcher<{requestSummary:Promise<WorkHomeSummary|null>}>();
  const [seen,setSeen]=useState<ReadonlySet<string>>(new Set());
  const disclosure=useRef<HTMLDetailsElement>(null);
  const markRead=(id:string)=>setSeen(current=>new Set([...current,id]));
  return <details className="jill-workspace__notifications" ref={disclosure}
    onToggle={event=>{if(event.currentTarget.open&&reader.state==="idle")reader.load("/app?index");}}
    onBlur={event=>{
      if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;
    }}
    onKeyDown={event=>{
      if(event.key!=="Escape"||!disclosure.current?.open)return;
      event.stopPropagation();
      disclosure.current.open=false;
      disclosure.current.querySelector("summary")?.focus();
    }}>
    <summary aria-label="HQ notifications" title="HQ notifications">
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 9h16c0-2-2-3-2-9M10 21h4"/>
      </svg>
    </summary>
    <div className="jill-workspace__notification-panel">
      <h2>Notifications</h2>
      {reader.state!=="idle"||!reader.data?<p role="status">Checking request notifications…</p>:
        <Suspense fallback={<p role="status">Checking request notifications…</p>}>
          <Await resolve={reader.data.requestSummary} errorElement={<p role="status">Notifications are unavailable.</p>}>
            {(summary:WorkHomeSummary|null)=>{
              const alerts=workAlerts(summary);
              if(!alerts)return <p role="status">Verified request notifications are unavailable.</p>;
              return <>
                <p>{alerts.filter(alert=>!seen.has(alert.id)).length} unread this session</p>
                {alerts.length===0?<p>No new requests or requested-date alerts in the feed.</p>:
                  <ul>{alerts.map(alert=><li key={alert.id} data-read={seen.has(alert.id)}>
                    <Link to={"/app/requests/"+encodeURIComponent(alert.request)} onClick={()=>{
                      markRead(alert.id);
                      if(disclosure.current)disclosure.current.open=false;
                    }}>
                      <strong>{alert.label} · #{requestShortId(alert.request)}</strong>
                      <time dateTime={alert.date}>{dateLabel(alert.date,{includeTime:alert.includeTime})}</time>
                    </Link>
                    {!seen.has(alert.id)&&<button type="button"
                      aria-label={`Mark ${alert.label.toLowerCase()} for #${requestShortId(alert.request)} as read`}
                      onClick={event=>{
                        event.currentTarget.closest("li")?.querySelector("a")?.focus();
                        markRead(alert.id);
                      }}>Mark read</button>}
                  </li>)}</ul>}
              </>;
            }}
          </Await>
        </Suspense>}
    </div>
  </details>;
}
