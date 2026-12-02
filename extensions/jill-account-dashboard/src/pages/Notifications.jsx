import {useEffect,useRef,useState} from 'preact/hooks';
import {customOrderStatus,customOrderDateTime} from './custom-order-presentation.mjs';
import {requestTypeLabel,requestTypeTone,requestTypeIcon} from './useWorkRequestActivity.mjs';
import {statusLabel} from './contact-request-presentation.mjs';
import {notificationPreferences,updateNotificationPreferences} from './notification-preferences.mjs';

export function requestNotifications(activity){
 const events=[];
 for(const row of activity.rows){
  const push=(kind,revision,at,status)=>{
   if(!Number.isFinite(Date.parse(at)))return;
   events.push({id:row.id+':'+kind+':'+revision,request:row.id,
    type:row.type,kind,at,status,route:kind==='reply'?'messages':'requests'});
  };
  if(row.ticket){
   for(const item of row.ticket.activity??[])push(item.kind,item.revision,item.occurred_at,item.status);
   continue;
  }
  let previous;
  row.order.timeline.forEach((event,index)=>{
   const changed=previous&&event.status!==previous;
   previous=event.status;
   if(event.kind==='merchant_message'&&event.author==='jill'&&event.note.trim())
    push('reply',event.revision,event.occurred_at);
   else if(changed)push('status',event.revision??index+1,event.occurred_at,event.status);
  });
 }
 return [...new Map(events.map(event=>[event.id,event])).values()]
  .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||a.id.localeCompare(b.id))
  .slice(0,30);
}

export function useNotificationPreferences(scope){
 const [preferences,setPreferences]=useState(()=>notificationPreferences());
 const [loaded,setLoaded]=useState(false);
 const latest=useRef(preferences);
 const writer=useRef(Promise.resolve());
 const key=scope?'jill-notification-state-v1:'+scope:null;
 const storage=typeof shopify==='undefined'?null:shopify.storage;
 useEffect(()=>{
  if(!key)return;
  let active=true;
  Promise.resolve().then(()=>storage?.read(key)).catch(()=>null).then(saved=>{
   if(!active)return;
   const next=notificationPreferences(saved);
   latest.current=next;
   setPreferences(next);
   setLoaded(true);
  });
  return ()=>{active=false;};
 },[key,storage]);

 const update=(ids,clear=false)=>{
  if(!loaded||!ids.length)return;
  const next=updateNotificationPreferences(latest.current,ids,clear);
  latest.current=next;
  setPreferences(next);
  if(storage&&key)writer.current=writer.current.then(()=>storage.write(key,next)).catch(()=>{});
 };
 return {loaded,read:new Set(preferences.read),cleared:new Set(preferences.cleared),update};
}

export default function Notifications({activity,events,read,onRead,onClear,onNavigate}){
 const [selecting,setSelecting]=useState(false);
 const [selection,setSelection]=useState(()=>new Set());
 const incomplete=activity.stale||!activity.orders||!activity.tickets||
  activity.tickets.some(ticket=>ticket.activity===undefined);
 const titles=new Map(activity.rows.map(row=>[row.id,row.title]));
 const selected=events.filter(event=>selection.has(event.id)).map(event=>event.id);
 const unread=events.filter(event=>!read.has(event.id)).map(event=>event.id);
 const apply=(action,ids)=>{
  action(ids);
  setSelection(new Set());
  setSelecting(false);
 };
 return <s-box padding="base">
  <s-stack direction="block" gap="small-200">
   <s-grid gridTemplateColumns="minmax(0, 1fr) auto" gap="small-200" alignItems="center">
    <s-stack direction="inline" gap="small-200" alignItems="center">
      <s-icon type="notification" tone="custom"/><s-heading>Notifications</s-heading>
      {selected.length>0&&<s-text color="subdued">{selected.length} selected</s-text>}
    </s-stack>
    {(events.length>0||(!activity.loading&&incomplete))&&
      <s-button variant="secondary" accessibilityLabel="Notification options"
        commandFor="jill-notification-options">⋯</s-button>}
   </s-grid>
   <s-menu id="jill-notification-options" accessibilityLabel="Notification options">
    {events.length>0&&<s-button onClick={()=>{
      setSelecting(previous=>!previous);
      setSelection(new Set());
    }}>{selecting?'Done selecting':'Select'}</s-button>}
    {selected.some(id=>!read.has(id))&&
      <s-button onClick={()=>apply(onRead,selected)}>Mark selected read</s-button>}
    {selected.length>0&&
      <s-button onClick={()=>apply(onClear,selected)}>Clear selected</s-button>}
    {unread.length>0&&
      <s-button onClick={()=>apply(onRead,unread)}>Mark all read</s-button>}
    {events.length>0&&
      <s-button onClick={()=>apply(onClear,events.map(event=>event.id))}>Clear all</s-button>}
    {incomplete&&<s-button onClick={activity.refresh}>Refresh</s-button>}
   </s-menu>
   {activity.loading&&events.length===0&&<s-text color="subdued">Checking updates…</s-text>}
   {!activity.loading&&incomplete&&<s-text color="subdued">Some updates are unavailable.</s-text>}
   {!activity.loading&&!incomplete&&events.length===0&&<s-text color="subdued">You’re all caught up.</s-text>}
   {events.length>0&&<s-scroll-box maxBlockSize="300px" accessibilityLabel="Recent notifications">
    <s-stack direction="block" gap="small-100">
    {events.map(event=>{
      const label=event.kind==='reply'?'JILL sent a reply':
        (event.type==='contact'?statusLabel[event.status]:customOrderStatus(event.status).label);
      const category=requestTypeLabel(event.type);
      const unreadRow=!read.has(event.id);
      const description=[titles.get(event.request)||category,customOrderDateTime(event.at)].join(' · ');
      return <s-grid key={event.id} gridTemplateColumns={selecting?'auto minmax(0, 1fr)':'minmax(0, 1fr)'}
        gap="small-100" alignItems="center">
        {selecting&&<s-checkbox accessibilityLabel={'Select '+description} checked={selection.has(event.id)}
          onChange={eventChange=>{
            const checked=eventChange.currentTarget.checked;
            setSelection(previous=>{
              const next=new Set(previous);
              if(checked)next.add(event.id);
              else next.delete(event.id);
              return next;
            });
          }}/>}
        <s-clickable padding="small-100 base" border="base base solid" borderRadius="large" background={unreadRow?'subdued':'base'}
          accessibilityLabel={(unreadRow?'Unread: ':'')+label+' · '+description}
          commandFor="jill-notifications" command="--hide"
          onClick={()=>onNavigate(event.route,{submissionId:event.request})}>
          <s-grid gridTemplateColumns="auto minmax(0, 1fr)" gap="small-200" alignItems="center">
            <s-box background="subdued" borderRadius="max" padding="small-200"><s-icon type={event.kind==='reply'?'chat':requestTypeIcon(event.type)} tone={event.kind==='reply'?'custom':requestTypeTone(event.type)}/></s-box>
            <s-stack direction="block" gap="small-100">
              {unreadRow?<s-text type="strong" tone="custom">{label}</s-text>:<s-text>{label}</s-text>}
              <s-text color="subdued">{description}</s-text>
            </s-stack>
          </s-grid>
        </s-clickable>
      </s-grid>;
    })}
    </s-stack>
   </s-scroll-box>}
  </s-stack>
 </s-box>;
}
