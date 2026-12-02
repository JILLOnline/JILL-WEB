import {useEffect,useState} from 'preact/hooks';
import {loadWorkCustomerContactTickets}
 from '../../../../shared/customer-contact-tickets.mjs';
import LinkGuestTicket from './LinkGuestTicket.jsx';
import {reasonLabel,statusLabel} from './contact-request-presentation.mjs';
import ContactThread from './ContactThread.jsx';
import {retainOwnedContactDrafts,updateOwnedContactDraft}
 from '../../../../shared/customer-contact-draft-ledger.mjs';

// Source-only My JILL Contact Requests screen. Future certified WORK
// gateway must validate the Shopify Customer session + exact ticket owner.
// Hard OFF until a separately approved account endpoint actually exists.
export default function ContactRequests({enabled=false,threadEnabled=false,replyEnabled=false,
 onNavigate,drafts={},onDraftsChange=()=>{}}){
 const [state,setState]=useState({status:'not_connected',tickets:[]});
 const [attempt,setAttempt]=useState(0);
 const [ticketFilter,setTicketFilter]=useState('all');
 useEffect(()=>{
  let active=true;
  const controller=new AbortController();
  setState({status:enabled===true?'loading':'not_connected',tickets:[]});
  if(enabled!==true)onDraftsChange({});
  const sessionToken=typeof shopify!=='undefined'?shopify.sessionToken:null;
  loadWorkCustomerContactTickets({
   enabled:enabled===true,sessionToken,signal:controller.signal,
  }).then(result=>{
   if(!active)return;
   if(result.state==='ready'){
    // Signed account owner list is the ONLY authorization to retain any
    // previously typed reply or pending operation across hub navigation.
    onDraftsChange(previous=>
     retainOwnedContactDrafts(previous,result.tickets));
    setState({status:'ready',tickets:result.tickets});
   }else{
    onDraftsChange({});
    setState({status:'not_connected',tickets:[]});
   }
  }).catch(()=>{
   if(active){
    onDraftsChange({}); // Fail closed on account change or source outage.
    setState({status:'error',tickets:[]});
   }
  });
  return ()=>{active=false;controller.abort();};
 },[enabled,attempt]);
 const filteredTickets=state.tickets.filter(ticket=>
  ticketFilter==='all'||(ticketFilter==='open'
    ?ticket.status!=='resolved':ticket.status==='resolved'));
 return <s-stack direction="block" gap="large">
  <s-section>
   <s-stack direction="block" gap="base">
    <s-heading>Contact Requests</s-heading>
    <s-text color="subdued">
     Your Contact Us inquiries will appear here after we can securely
     verify they belong to this Shopify customer account.
    </s-text>
    {state.status==='not_connected'&&<s-banner tone="info">
      Contact Us history is not connected to My JILL yet.
      Messages sent through the website contact form are not automatically
      linked to an account by email or phone number.
    </s-banner>}
    {state.status==='loading'&&<s-stack direction="inline"
      gap="small-200" alignItems="center">
      <s-spinner size="small"/>
      <s-text>Checking verified contact requests…</s-text>
    </s-stack>}
    {state.status==='error'&&<s-stack direction="block" gap="base">
      <s-banner tone="warning">
       We couldn't verify Contact Requests. No other account's
       information is displayed.
      </s-banner>
      <s-button variant="secondary" onClick={()=>setAttempt(n=>n+1)}>
       Try again
      </s-button>
    </s-stack>}
    <LinkGuestTicket enabled={state.status==='ready'&&enabled===true} onLinked={()=>setAttempt(n=>n+1)}/>
    {state.status==='ready'&&<>
      {state.tickets.length>0&&
       <s-select label="Filter verified Contact Requests"
         value={ticketFilter}
         onChange={event=>setTicketFilter(event.currentTarget.value)}>
         <s-option value="all">All requests ({state.tickets.length})</s-option>
         <s-option value="open">Active ({state.tickets.filter(t=>t.status!=='resolved').length})</s-option>
         <s-option value="resolved">Resolved ({state.tickets.filter(t=>t.status==='resolved').length})</s-option>
       </s-select>}
      {state.tickets.length===0&&<s-banner tone="info">
        No verified Contact Us inquiries are linked to this account.
        Guest inquiries stay private to JILL until ownership is verified.
      </s-banner>}
      {state.tickets.length>0&&filteredTickets.length===0&&
       <s-text color="subdued">No verified tickets match this filter.</s-text>}
      {filteredTickets.map(ticket=><s-box key={ticket.ticket_id}
       background="base" padding="base" borderRadius="large"
       border="base base solid">
       <s-stack direction="block" gap="small-200">
        <s-heading>{reasonLabel[ticket.reason]}</s-heading>
        <s-badge>{statusLabel[ticket.status]}</s-badge>
        {Object.hasOwn(drafts,ticket.ticket_id)&&
         drafts[ticket.ticket_id]?.operation&&
         <s-badge tone="warning">Reply needs verification</s-badge>}
        {Object.hasOwn(drafts,ticket.ticket_id)&&
         !drafts[ticket.ticket_id]?.operation&&
         Boolean(drafts[ticket.ticket_id]?.text?.trim())&&
         <s-badge>Unsent reply in this session</s-badge>}
        <s-text color="subdued">Tracking revision {ticket.revision}</s-text>
        <s-text color="subdued">{ticket.ticket_id}</s-text>
        <s-text color="subdued">
          Last verified update: {ticket.updated_at}
        </s-text>
        <ContactThread ticketId={ticket.ticket_id}
         enabled={enabled===true&&threadEnabled===true}
         v2Enabled={enabled===true&&threadEnabled===true&&replyEnabled===true&&
          Object.hasOwn(drafts,ticket.ticket_id)}
         draft={Object.hasOwn(drafts,ticket.ticket_id)
          ?drafts[ticket.ticket_id]:{}}
         onDraftChange={(change,meta)=>onDraftsChange(previous=>
          updateOwnedContactDraft(previous,ticket.ticket_id,change,meta))}/>
        <s-text color="subdued">
         {replyEnabled===true&&enabled===true&&threadEnabled===true
          ?'Reply availability is verified separately inside each claimed conversation.'
          :'Customer replies to Contact Us messages remain disabled pending a separate authorization review.'}
        </s-text>
       </s-stack>
      </s-box>)}
      <s-button variant="secondary" onClick={()=>setAttempt(n=>n+1)}>
       Refresh verified inquiries
      </s-button>
    </>}
    <s-button variant="secondary" onClick={()=>onNavigate('custom-orders')}>
     View Custom Orders
    </s-button>
   </s-stack>
  </s-section>
 </s-stack>;
}
