import {useEffect,useState} from 'preact/hooks';
import {customOrderDateTime,customOrderDateOnly,customOrderStatus,customOrderShortId,customOrderFulfillment}
 from './custom-order-presentation.mjs';
import {REQUEST_TYPES,requestTypeLabel,requestTypeTone,requestTypeIcon} from './useWorkRequestActivity.mjs';
import LinkGuestTicket from './LinkGuestTicket.jsx';

export default function Requests({requestedId,activity:state,onNavigate,unread,onRead}){
 const {rows,refresh}=state;
 const [filter,setFilter]=useState('all');
 const [selected,setSelected]=useState(null);
 const [linked,setLinked]=useState(false);
 useEffect(()=>{
  if(!requestedId)return;
  setFilter('all');
  setSelected(requestedId);
 },[requestedId]);
 const visible=rows.filter(row=>filter==='all'||row.type===filter);
 const current=visible.find(row=>row.id===selected);
 useEffect(()=>{
  if(!state.loading&&current)onRead(current.id,Date.parse(current.updated));
 },[state.loading,current,onRead]);
 return <s-section>
  <s-stack direction="block" gap="small-200">
   {linked&&<s-banner tone="success">Guest ticket linked to your account.</s-banner>}
   {state.loading?<s-stack direction="inline" gap="small-200" alignItems="center">
    <s-spinner size="small"/><s-text>Checking your requests…</s-text>
   </s-stack>:<>
    {(!state.orders||!state.tickets)&&<s-banner tone="warning">
     {!state.orders&&!state.tickets?"We couldn’t verify your requests.":
      !state.orders?"Event and Custom Order history is temporarily unavailable.":"Contact Us history is temporarily unavailable."}
    </s-banner>}
    {rows.length>0&&<s-select label="Request type" value={filter}
      onChange={event=>{setFilter(event.currentTarget.value);setSelected(null);}}>
      {[['all','All requests'],...REQUEST_TYPES].map(([id,label])=><s-option key={id} value={id}>{label}</s-option>)}
    </s-select>}
    {visible.length===0&&(state.orders||state.tickets)&&
      <s-text>{rows.length?'No requests match this filter.':'No requests yet.'}</s-text>}
    {visible.map(row=><s-box key={row.id} border="base base solid" borderRadius="base">
      <s-clickable inlineSize="100%" padding="small-100 base" accessibilityLabel={(selected===row.id?'Hide ':'View ')+row.title}
        onClick={()=>setSelected(previous=>previous===row.id?null:row.id)}>
        <s-grid inlineSize="100%" gridTemplateColumns="minmax(0, 1fr) auto" gap="small-200" alignItems="center">
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-text type="strong" tone={selected===row.id?'custom':'neutral'}>{row.title}</s-text>
            <s-stack direction="inline" gap="small-100" alignItems="center">
              <s-icon type={requestTypeIcon(row.type)} tone={requestTypeTone(row.type)}/>
              <s-text color="subdued">{requestTypeLabel(row.type)}</s-text>
            </s-stack>
          </s-stack>
          <s-stack direction="inline" gap="small-200" alignItems="center">
            {unread.has(row.id)&&<s-badge tone="info">{unread.get(row.id).length} new</s-badge>}
            <s-badge tone={row.status.tone}>{row.status.label}</s-badge>
            <s-icon type={selected===row.id?'chevron-up':'chevron-down'}/>
          </s-stack>
        </s-grid>
      </s-clickable>
      {selected===row.id&&<s-box padding="base" background="subdued" borderRadius="base">
        <s-stack direction="block" gap="base">
          <s-stack direction="inline" justifyContent="end" gap="small-200" alignItems="center">
            <s-text color="subdued">Updated {customOrderDateTime(row.updated)}</s-text>
          </s-stack>
          {row.order?<OrderDetail order={row.order} status={row.status}/>:
            <s-box padding="small-100 base" background="base" borderRadius="base">
              <SubmittedField label="Received" value={customOrderDateTime(row.ticket.created_at)}/>
            </s-box>}
          <s-stack direction="inline" justifyContent="end" gap="small-200">
            <s-button variant="primary" commandFor="my-jill-request-details" command="--show">
              Open request
            </s-button>
            <s-button variant="secondary" onClick={()=>onNavigate('messages',{submissionId:row.id})}>
              Open message
            </s-button>
          </s-stack>
          <RequestDetails row={row}/>
        </s-stack>
      </s-box>}
    </s-box>)}
    <s-stack direction="inline" gap="small-200">
     <LinkGuestTicket enabled={Boolean(state.tickets)} onLinked={()=>{setLinked(true);refresh();}} collapsed={true}/>
     <s-button variant="secondary" onClick={refresh}>Refresh requests</s-button>
    </s-stack>
   </>}
  </s-stack>
 </s-section>;
}

function RequestDetails({row}){
 return <s-modal id="my-jill-request-details" heading={row.title} size="large">
  <s-stack direction="block" gap="base">
   <s-stack direction="inline" alignItems="center" gap="small-200">
    <s-text type="strong">{requestTypeLabel(row.type)}</s-text>
            <s-badge tone={row.status.tone}>{row.status.label}</s-badge>
   </s-stack>
   <s-text color="subdued">{customOrderShortId(row.id)} · Updated {customOrderDateTime(row.updated)}</s-text>
   {row.order?<><SubmittedRequest order={row.order}/>
    <s-text>{row.status.detail}</s-text>
    <OrderTrackingHistory order={row.order}/>
   </>:<s-box padding="base" borderRadius="base" background="subdued">
    <s-stack direction="block" gap="small-200">
     <s-heading>What you submitted</s-heading>
     <SubmittedField label="Reason" value={row.title}/>
     <SubmittedField label="Received" value={customOrderDateTime(row.ticket.created_at)}/>
    </s-stack>
   </s-box>}
  </s-stack>
  <s-button slot="primary-action" commandFor="my-jill-request-details" command="--hide">Done</s-button>
 </s-modal>;
}

function SubmittedField({label,value}){
 return <s-stack direction="block" gap="small-100">
  <s-text color="subdued">{label}</s-text>
  <s-text>{value}</s-text>
 </s-stack>;
}

function SubmittedRequest({order}){
 const {items,date_needed,fulfillment,submitted_details:details=[]}=order.summary;
 const requestFields=details.filter(field=>field.item===undefined);
 return <s-box padding="base" borderRadius="base" background="subdued">
  <s-stack direction="block" gap="base">
   <s-heading>What you submitted</s-heading>
   <s-query-container>
    <s-grid gridTemplateColumns="@container (inline-size >= 420px) 'repeat(2, minmax(0, 1fr))', 1fr" gap="small-300">
     {date_needed&&<SubmittedField label="Requested date" value={customOrderDateOnly(date_needed)}/>}
     {fulfillment&&<SubmittedField label="Fulfillment" value={customOrderFulfillment(fulfillment)}/>}
     {requestFields.map((field,index)=><SubmittedField key={index} label={field.label} value={field.value}/>)}
    </s-grid>
   </s-query-container>
   {items.map((item,index)=><s-box key={index} background="base" borderRadius="base" padding="small-300">
    <s-stack direction="block" gap="small-200">
     <s-stack direction="inline" alignItems="center" justifyContent="space-between" gap="small-200">
      <s-text type="strong">{item.title}</s-text>
      <s-badge>Qty {item.quantity}</s-badge>
     </s-stack>
     {details.filter(field=>field.item===index).map((field,fieldIndex)=>
      <SubmittedField key={fieldIndex} label={field.label} value={field.value}/>)}
    </s-stack>
   </s-box>)}
   {!details.length&&<s-text color="subdued">Additional form answers are unavailable for this request.</s-text>}
  </s-stack>
 </s-box>;
}

function OrderDetail({order,status}){
 const {items,date_needed,fulfillment}=order.summary;
 return <>
  <s-box padding="small-100 base" background="base" borderRadius="base" border="base base solid">
   <s-stack direction="block" gap="small-300">
    <s-text>{status.detail}</s-text>
    {(date_needed||fulfillment)&&<s-query-container>
     <s-grid gridTemplateColumns="@container (inline-size >= 360px) 'repeat(2, minmax(0, 1fr))', 1fr" gap="small-300">
      {date_needed&&<SubmittedField label="Requested date" value={customOrderDateOnly(date_needed)}/>}
      {fulfillment&&<SubmittedField label="Fulfillment" value={customOrderFulfillment(fulfillment)}/>}
     </s-grid>
    </s-query-container>}
    {items.map((item,index)=><s-stack key={index} direction="inline" gap="small-200"
      alignItems="center" justifyContent="space-between">
     <s-text type="strong">{item.title}</s-text>
     <s-badge color="subdued">Qty {item.quantity}</s-badge>
    </s-stack>)}
   </s-stack>
  </s-box>
  <OrderTrackingHistory order={order} background="base"/>
 </>;
}

function OrderTrackingHistory({order,background='subdued'}){
 const history=order.timeline.filter(item=>!order.timeline_version||item.kind==='status');
 if(!history.length)return null;
 return <s-stack direction="block" gap="small-200">
   <s-heading>Tracking history</s-heading>
   <s-box padding="small-300" background={background} borderRadius="base" border="base base solid">
    <s-stack direction="block" gap="small-100">
     {history.map((item,index)=><s-stack key={index} direction="block" gap="small-100">
      {index>0&&<s-divider/>}
      <s-stack direction="inline" gap="small-200" justifyContent="space-between" alignItems="center">
       <s-text type="strong">{customOrderStatus(item.status).label}</s-text>
       <s-text color="subdued">{customOrderDateTime(item.occurred_at)}</s-text>
      </s-stack>
      {item.note&&<s-text>{item.note}</s-text>}
     </s-stack>)}
    </s-stack>
   </s-box>
 </s-stack>;
}
