import {useEffect,useState} from 'preact/hooks';
import {loadWorkCustomerConversationState}
 from '../../../../shared/customer-custom-orders.mjs';
import {projectMyJillRecentRequests}
 from './myjill-recent-requests.mjs';
import {customOrderShortId,customOrderStatus,customOrderNextStep,customOrderDateTime,
 customOrderDateOnly,customOrderFulfillment,customOrderReadRecovery}
 from './custom-order-presentation.mjs';

// Uses exactly the same signed Shopify Customer Account reader as Custom
// Orders and Messages. No email matching, guest claims or shadow request DB.
export default function RecentRequests({onNavigate}){
 const [attempt,setAttempt]=useState(0);
 const [recovery,setRecovery]=useState('');
 const [state,setState]=useState({status:'loading',recent:[],total:0});
 useEffect(()=>{
  let active=true;
  const controller=new AbortController();
  setState({status:'loading',recent:[],total:0});
  setRecovery('');
  const sessionToken=typeof shopify!=='undefined'?shopify.sessionToken:null;
  loadWorkCustomerConversationState({sessionToken,signal:controller.signal})
   .then(({orders})=>{
    if(!active)return;
    const projected=projectMyJillRecentRequests(orders);
    const replies=orders.flatMap(order=>{
     const reply=order.timeline.findLast(event=>event.public_reply===true);
     return reply?[{id:order.submission_id,at:reply.occurred_at}]:[];
    }).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
    setState({status:'ready',...projected,replies});
   })
   .catch(error=>{
    if(active){
      setState({status:'unavailable',recent:[],total:0});
      setRecovery(customOrderReadRecovery(error));
    }
   });
  return ()=>{active=false;controller.abort();};
 },[attempt]);
 return <s-stack direction="block" gap="base">
  <s-stack direction="inline" justifyContent="space-between" alignItems="center">
   <s-heading>Your recent requests</s-heading>
   {state.status==='ready'&&<s-badge tone="info">
    {state.total} verified {state.total===1?'request':'requests'}
   </s-badge>}
  </s-stack>
  {state.status==='loading'&&
   <s-stack direction="inline" gap="small-200" alignItems="center">
    <s-spinner size="small"/>
    <s-text color="subdued">Checking your signed-in requests…</s-text>
   </s-stack>}
  {state.status==='unavailable'&&
   <s-banner tone="warning">
    Recent requests couldn't be verified. We won't show unconfirmed
    activity from another account.
    {recovery&&` ${recovery}`}
    <s-button variant="secondary" onClick={()=>setAttempt(x=>x+1)}>
     Try again
    </s-button>
   </s-banner>}
  {state.status==='ready'&&state.replies.map(reply=>
   <s-banner key={reply.id} tone="info">
    JILL replied to Custom Order {customOrderShortId(reply.id)} · {customOrderDateTime(reply.at)}
    <s-button onClick={()=>onNavigate('messages',{submissionId:reply.id})}>View reply</s-button>
   </s-banner>)}
  {state.status==='ready'&&state.focus&&
   <s-box padding="base" background="subdued" borderRadius="large">
    <s-stack direction="block" gap="small-300">
     <s-heading>One request to check</s-heading>
     <s-text type="strong">
      {customOrderNextStep(state.focus.status).heading}
     </s-text>
     <s-text color="subdued">
      {customOrderNextStep(state.focus.status).text}
     </s-text>
     <s-text color="subdued">
      {customOrderShortId(state.focus.submission_id)} ·
      Status and instructions are shown only from verified request history.
     </s-text>
     <s-button variant="primary"
      onClick={()=>onNavigate('custom-orders',{
       submissionId:state.focus.submission_id,
      })}>
      Review this request
     </s-button>
    </s-stack>
   </s-box>}
  {state.status==='ready'&&state.total===0&&
   <s-box padding="base" background="subdued" borderRadius="large">
    <s-stack direction="block" gap="small-300">
     <s-heading>Your next celebration starts here</s-heading>
     <s-text color="subdued">
      Once a Custom Order is linked to your signed-in account, its updates
      will appear here. Guest requests stay separate unless securely claimed.
     </s-text>
     <s-button variant="secondary" onClick={()=>onNavigate('custom-orders')}>
      Explore Custom Orders
     </s-button>
    </s-stack>
   </s-box>}
  {state.status==='ready'&&state.recent.map(item=>{
   const status=customOrderStatus(item.status);
   const nextStep=customOrderNextStep(item.status);
   return <s-box key={item.submission_id}
    padding="base" borderRadius="large" background="base"
    border="base base solid">
    <s-stack direction="block" gap="small-300">
     <s-text color="subdued">
      CUSTOM REQUEST · {customOrderShortId(item.submission_id)}
     </s-text>
     <s-text type="strong">{item.title}</s-text>
     <s-stack direction="inline" gap="small-200" alignItems="center">
      <s-badge tone={status.tone}>{status.label}</s-badge>
      <s-text color="subdued">
       Updated {customOrderDateTime(item.updated_at)}
      </s-text>
     </s-stack>
     {(item.requested_quantity!==null||item.date_needed||item.fulfillment)&&
      <s-stack direction="inline" gap="small-200">
       {item.requested_quantity!==null&&
        <s-text color="subdued">Requested quantity: {item.requested_quantity}</s-text>}
       {item.date_needed&&
        <s-text color="subdued">Needed by {customOrderDateOnly(item.date_needed)}</s-text>}
       {item.fulfillment&&
        <s-text color="subdued">{customOrderFulfillment(item.fulfillment)}</s-text>}
      </s-stack>}
     <s-box padding="small-300" background="subdued" borderRadius="base">
      <s-stack direction="block" gap="small-100">
       <s-text>{status.detail}</s-text>
       <s-text type="strong">{nextStep.heading}</s-text>
       <s-text color="subdued">{nextStep.text}</s-text>
      </s-stack>
     </s-box>
     <s-stack direction="inline" gap="small-200">
      <s-button variant="primary"
       onClick={()=>onNavigate('custom-orders',{
        submissionId:item.submission_id,
       })}>Track details</s-button>
      <s-button variant="secondary"
       onClick={()=>onNavigate('messages',{
        submissionId:item.submission_id,
       })}>Conversation</s-button>
     </s-stack>
    </s-stack>
   </s-box>;
  })}
  {state.status==='ready'&&
   <s-stack direction="inline" gap="base">
    {state.total>0&&<s-button variant="primary" onClick={()=>onNavigate('custom-orders')}>
     View all requests
    </s-button>}
    <s-button variant="secondary" onClick={()=>setAttempt(x=>x+1)}>
     Refresh activity
    </s-button>
   </s-stack>}
 </s-stack>;
}
