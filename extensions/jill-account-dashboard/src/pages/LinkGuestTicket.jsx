import {useRef,useState} from 'preact/hooks';
import {claimWorkCustomerContactTicket} from '../../../../shared/customer-contact-claim.mjs';

export default function LinkGuestTicket({enabled,onLinked,collapsed=false}){
 const [expanded,setExpanded]=useState(!collapsed);
 const [claimId,setClaimId]=useState('');
 const [claimCode,setClaimCode]=useState('');
 const [claimState,setClaimState]=useState('idle');
 const claiming=useRef(false);
 const linkClaim=async()=>{
  if(!enabled||claiming.current)return;
  claiming.current=true;
  setClaimState('checking');
  try{
   await claimWorkCustomerContactTicket({
    enabled:true,sessionToken:shopify.sessionToken,
    ticketId:claimId.trim(),claimCode:claimCode.trim(),
   });
   // Once verified, remove the private proof from the UI memory.
   setClaimCode('');setClaimId('');
   setClaimState('claimed');
   onLinked();
  }catch(error){
   setClaimState(error.message==='contact_claim_unverified'
    ?'unverified':'unconfirmed');
  }finally{claiming.current=false;}
 };
 if(!enabled)return null;
 if(!expanded)return <s-button variant="secondary" onClick={()=>setExpanded(true)}>Link a guest ticket</s-button>;
 return      <s-box padding="base" background="subdued" borderRadius="large">
      <s-stack direction="block" gap="small-200">
       <s-heading>Link a Contact Us ticket to My JILL</s-heading>
       <s-text color="subdued">
        Enter the ticket ID and private claim code you saved from the
        website form. Your Shopify sign-in verifies who will own it.
        Email or phone details alone cannot link tickets.
       </s-text>
       <s-text-field label="Contact ticket ID" value={claimId}
         disabled={claimState==='checking'}
         onInput={event=>setClaimId(event.currentTarget.value)} />
       <s-text-field label="Private claim code" type="password"
         value={claimCode} disabled={claimState==='checking'}
         onInput={event=>setClaimCode(event.currentTarget.value)} />
       {claimState==='claimed'&&<s-banner tone="success">
         Ticket linked to your verified account. Refreshing your history.
       </s-banner>}
       {['unconfirmed','unverified'].includes(claimState)&&
        <s-banner tone="warning">
         {claimState==='unverified'
           ?"This ticket could not be linked with that code. No account history was changed."
           :"We couldn't confirm the claim. Retry with the same ticket and code; do not create another request."}
        </s-banner>}
       <s-button variant="primary"
         disabled={claimState==='checking'||!claimId.trim()||!claimCode.trim()}
         onClick={linkClaim}>
         {claimState==='checking'?'Verifying…':'Link verified ticket'}
       </s-button>
      </s-stack>
     </s-box>;
}
