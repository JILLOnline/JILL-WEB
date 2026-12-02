import {useEffect,useRef,useState} from 'preact/hooks';
import {loadWorkCustomerConversationState} from '../../../../shared/customer-custom-orders.mjs';
import {loadWorkCustomerContactTickets} from '../../../../shared/customer-contact-tickets.mjs';
import {retainOwnedMessageDrafts} from '../../../../shared/customer-message-selection.mjs';
import {retainOwnedContactDrafts} from '../../../../shared/customer-contact-draft-ledger.mjs';
import {customOrderStatus,customOrderTitle} from './custom-order-presentation.mjs';
import {reasonLabel,statusLabel} from './contact-request-presentation.mjs';

export const REQUEST_TYPES=[
 ['event','Event'],['custom_order','Custom Order'],['contact','Contact Us'],
];
export const requestTypeLabel=type=>REQUEST_TYPES.find(([id])=>id===type)?.[1]??'Request';

const REQUEST_TONES={event:'info',contact:'warning',custom_order:'success'};
export const requestTypeTone=type=>REQUEST_TONES[type]??'neutral';
const REQUEST_ICONS={event:'calendar',contact:'email',custom_order:'order'};
export const requestTypeIcon=type=>REQUEST_ICONS[type]??'order';

const ACTIVITY_REFRESH_MS=45_000;
const MANUAL_REFRESH_INTERVAL_MS=3_000;

class RetryableActivityRead extends Error {}

async function activityRequest(url,options){
 const response=await fetch(url,options);
 if(response.status===429||response.status>=500)throw new RetryableActivityRead();
 return response;
}

export function useWorkRequestActivity({onDraftsChange,onContactDraftsChange,enabled=true}){
 const [state,setState]=useState({loading:true,orders:null,tickets:null,replyEnabled:false,stale:false});
 const refreshAction=useRef(null);
 const refresh=()=>refreshAction.current?.(true);
 useEffect(()=>{
  if(!enabled)return;
  let active=true;
  let inFlight=false;
  let lastStarted=0;
  const controller=new AbortController();
  const sessionToken=typeof shopify!=='undefined'?shopify.sessionToken:null;
  const read=async(manual=false)=>{
   if(!active||inFlight)return;
   const visible=typeof document==='undefined'||document.visibilityState!=='hidden';
   const interval=manual?MANUAL_REFRESH_INTERVAL_MS:ACTIVITY_REFRESH_MS;
   if((!manual&&!visible)||Date.now()-lastStarted<interval)return;
   inFlight=true;
   lastStarted=Date.now();
   try{
    const options={sessionToken,signal:controller.signal,request:activityRequest};
    const [orderList,contactList]=await Promise.allSettled([
     loadWorkCustomerConversationState(options),
     loadWorkCustomerContactTickets({...options,enabled:true}),
    ]);
    if(!active)return;
    const orders=orderList.status==='fulfilled'?orderList.value.orders:null;
    const tickets=contactList.status==='fulfilled'&&contactList.value.state==='ready'?
     contactList.value.tickets:null;
    const keepOrders=orderList.status==='rejected'&&orderList.reason instanceof RetryableActivityRead;
    const keepTickets=contactList.status==='rejected'&&contactList.reason instanceof RetryableActivityRead;
    if(!keepOrders)onDraftsChange(previous=>orders?retainOwnedMessageDrafts(previous,orders):{});
    if(!keepTickets)onContactDraftsChange(previous=>tickets?retainOwnedContactDrafts(previous,tickets):{});
    setState(previous=>({
     loading:false,
     orders:keepOrders?previous.orders:orders,
     tickets:keepTickets?previous.tickets:tickets,
     replyEnabled:orderList.status==='fulfilled'&&orderList.value.replyEnabled===true,
     stale:keepOrders||keepTickets,
    }));
   }finally{
    inFlight=false;
   }
  };
  refreshAction.current=read;
  void read();
  const background=()=>{void read();};
  const timer=setInterval(background,ACTIVITY_REFRESH_MS);
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',background);
  return ()=>{
   active=false;
   refreshAction.current=null;
   controller.abort();
   clearInterval(timer);
   if(typeof document!=='undefined')document.removeEventListener('visibilitychange',background);
  };
 },[enabled]);

 const rows=[
  ...(state.orders??[]).map(order=>({
   id:order.submission_id,type:order.summary.request_type??(order.summary.items.length?'custom_order':'request'),
   title:order.summary.request_type==='event'?'Event request':customOrderTitle(order.summary),
   status:customOrderStatus(order.status),updated:order.updated_at,order,
  })),
  ...(state.tickets??[]).map(ticket=>({
   id:ticket.ticket_id,type:'contact',title:reasonLabel[ticket.reason],
   status:{label:statusLabel[ticket.status],tone:ticket.status==='resolved'?'success':'info'},
   updated:ticket.updated_at,ticket,
  })),
 ].sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated)||a.id.localeCompare(b.id));
 return {...state,rows,refresh};
}
