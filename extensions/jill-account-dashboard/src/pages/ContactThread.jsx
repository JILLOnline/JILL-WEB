import {useEffect,useState} from 'preact/hooks';
import {loadOwnedContactThread} from '../../../../shared/customer-contact-thread.mjs';
import ContactConversationV2 from './ContactConversationV2.jsx';
import InboxHistory from './InboxHistory.jsx';

// Status and public messages only. Not a composer, delivery receipt, email,
// notification, Shopify Order, private contact form or staff action.
export default function ContactThread({ticketId,enabled=false,v2Enabled=false,
 initiallyOpen=false,readOnlyFallback=false,draft={},onDraftChange=()=>{},onSeen}){
 const [opened,setOpened]=useState(initiallyOpen);
 const [attempt,setAttempt]=useState(0);
 const [state,setState]=useState({status:'closed',messages:[]});
 useEffect(()=>{
  if(!opened||enabled!==true||v2Enabled===true){
   setState({status:'closed',messages:[]});
   return;
  }
  let active=true;
  const controller=new AbortController();
  const sessionToken=typeof shopify!=='undefined'?shopify.sessionToken:null;
  setState({status:'loading',messages:[]});
  loadOwnedContactThread({
   enabled:true,ticketId,sessionToken,signal:controller.signal,
  }).then(result=>{
   if(active)setState({status:result.state,messages:result.messages});
  }).catch(()=>{
   if(active)setState({status:'error',messages:[]});
  });
  return ()=>{active=false;controller.abort();};
 },[ticketId,enabled,opened,attempt,v2Enabled]);
 useEffect(()=>{
  if(opened&&state.status==='ready'&&state.messages.length)
   onSeen?.(Math.max(...state.messages.map(message=>Date.parse(message.created_at))));
 },[opened,state,onSeen]);
 // The original V1 read remains unchanged until V2 has its own approval.
 // Both V2 and the existing Contact account/ticket flags must opt in.
 if(v2Enabled===true)return <ContactConversationV2 ticketId={ticketId}
  enabled={enabled===true} initiallyOpen={initiallyOpen} readOnlyFallback={readOnlyFallback} draft={draft} onDraftChange={onDraftChange} onSeen={onSeen}/>;
 if(enabled!==true)return <s-text color="subdued">
  Verified My JILL conversation history is not connected yet.
 </s-text>;
 return <s-stack direction="block" gap="small-200">
  {!initiallyOpen&&<s-button variant="secondary" onClick={()=>setOpened(x=>!x)}>
   {opened?'Hide verified conversation':'View verified conversation'}
  </s-button>}
  {opened&&state.status==='loading'&&<s-text>Checking your verified conversation…</s-text>}
  {opened&&state.status==='error'&&<>
   <s-banner tone="warning">
    We couldn’t load this conversation.
   </s-banner>
   <s-button variant="secondary" onClick={()=>setAttempt(x=>x+1)}>
    Try again
   </s-button>
  </>}
  {opened&&state.status==='ready'&&<>
   {state.messages.length===0?
     <s-text color="subdued">No messages yet.</s-text>:
     <InboxHistory key={ticketId} messages={state.messages.map(message=>({
      id:message.sequence,author:'merchant',at:message.created_at,text:message.text,
     }))}/>}
   <s-button variant="secondary" onClick={()=>setAttempt(x=>x+1)}>
    Refresh conversation
   </s-button>
  </>}
 </s-stack>;
}
