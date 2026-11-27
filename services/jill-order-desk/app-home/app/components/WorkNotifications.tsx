import {workNotificationPath} from "../work-contact-navigation";
import {createContext,useCallback,useContext,useEffect,useRef,type ReactNode} from "react";
import {Link,useFetcher} from "react-router";
import {dateLabel,requestShortId} from "../../../inbox-display.mjs";

type Notification={
  event_key:string;submission_id:string;revision:number;read:boolean;
  kind:"request_received"|"customer_reply"|"contact_received"|"contact_reply";
  request_type:"event"|"custom_order"|"contact";occurred_at:string;
};
type Feed={state:"ready";unread:number;unread_messages:number;events:Notification[]};
type ContextValue={feed:Feed|null;loading:boolean;markRead:(keys:string[])=>void};
const Context=createContext<ContextValue>({feed:null,loading:false,markRead:()=>{}});
const PATH="/app/notifications";
export const useWorkNotifications=()=>useContext(Context);

export function WorkNotificationProvider({children}:{children:ReactNode}){
  const fetcher=useFetcher<Feed|{state:string}>();
  const {load,submit,state}=fetcher;
  const stateRef=useRef(state);
  stateRef.current=state;
  const refresh=useCallback(()=>{
    if(document.visibilityState==="visible"&&stateRef.current==="idle")void load(PATH);
  },[load]);
  useEffect(()=>{
    refresh();
    const timer=window.setInterval(refresh,30000);
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("focus",refresh);
    return ()=>{
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("focus",refresh);
    };
  },[refresh]);
  const markRead=useCallback((keys:string[])=>{
    if(keys.length)void submit({keys},{action:PATH,method:"POST",encType:"application/json"});
  },[submit]);
  const feed=fetcher.data?.state==="ready"&&"events" in fetcher.data?fetcher.data:null;
  return <Context.Provider value={{feed,loading:!fetcher.data,markRead}}>{children}</Context.Provider>;
}

export function WorkNotifications({unifiedContact=false}:{unifiedContact?:boolean}={}){
  const {feed,loading,markRead}=useWorkNotifications();
  const disclosure=useRef<HTMLDetailsElement>(null);
  const label=feed?.unread?"HQ notifications, "+feed.unread+" unread":"HQ notifications";
  return <details className="jill-workspace__notifications" ref={disclosure}
    onBlur={event=>{
      if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;
    }}
    onKeyDown={event=>{
      if(event.key!=="Escape"||!disclosure.current?.open)return;
      event.stopPropagation();
      disclosure.current.open=false;
      disclosure.current.querySelector("summary")?.focus();
    }}>
    <summary aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 9h16c0-2-2-3-2-9M10 21h4"/>
      </svg>
      {feed&&feed.unread>0&&<span className="jill-workspace__notification-count"
        aria-hidden="true">{feed.unread>99?"99+":feed.unread}</span>}
    </summary>
    <div className="jill-workspace__notification-panel">
      <h2>Notifications</h2>
      {!feed?<p role="status">{loading?"Checking notifications…":"Notifications are unavailable."}</p>:<>
        <p>{feed.unread} unread</p>
        {feed.events.length===0?<p>No requests, Contact Us tickets, or customer replies yet.</p>:
          <ul>{feed.events.map(event=>{
            const label=event.kind==="contact_received"?"New Contact Us ticket":
              event.kind==="contact_reply"?"Contact Us reply":
              event.kind==="customer_reply"?"Customer reply":
              event.request_type==="event"?"New Event request":"New Custom Order";
            const path=workNotificationPath(event,unifiedContact);
            return <li key={event.event_key} data-read={event.read}>
              <Link to={path} onClick={()=>{
                if(!event.read&&(event.kind==="request_received"||event.kind==="contact_received"||
                   (event.kind==="contact_reply"&&!unifiedContact)))
                  markRead([event.event_key]);
                if(disclosure.current)disclosure.current.open=false;
              }}>
                <strong>{label} · #{requestShortId(event.submission_id)}</strong>
                <time dateTime={event.occurred_at}>{dateLabel(event.occurred_at,{includeTime:true})}</time>
              </Link>
              {!event.read&&<button type="button" onClick={click=>{
                click.currentTarget.closest("li")?.querySelector("a")?.focus();
                markRead([event.event_key]);
              }} aria-label={`Mark ${label.toLowerCase()} for #${requestShortId(event.submission_id)} as read`}>Mark read</button>}
            </li>;
          })}</ul>}
      </>}
    </div>
  </details>;
}
