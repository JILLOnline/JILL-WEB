import {useState} from 'preact/hooks';
import {useAccountScope} from '../hub/useAccountScope.mjs';
import ContactRequests from '../pages/ContactRequests.jsx';

function OwnedContact({account,threadEnabled,replyEnabled,onNavigate}){
 const [drafts,setDrafts]=useState({});
 const session=account.session;
 if(account.status!=='ready'||!session||session.signal.aborted)return null;
 const changeDrafts=change=>{
  if(session.signal.aborted)return;
  setDrafts(previous=>session.signal.aborted?previous:
   typeof change==='function'?change(previous):change);
 };
 return <ContactRequests enabled threadEnabled={threadEnabled===true}
  replyEnabled={threadEnabled===true&&replyEnabled===true} session={session}
  onNavigate={onNavigate} drafts={drafts} onDraftsChange={changeDrafts}/>;
}

// Isolated source only. A fresh Shopify principal fences this ONE draft owner;
// no ninth route, new authentication system or runtime feature activation.
export default function ContactComposition({
 enabled=false,threadEnabled=false,replyEnabled=false,onNavigate=()=>{},
}){
 const account=useAccountScope(enabled===true);
 if(enabled!==true||!account.scope)return <ContactRequests enabled={false} onNavigate={onNavigate}/>;
 return <OwnedContact key={account.scope} account={account}
  threadEnabled={threadEnabled} replyEnabled={replyEnabled} onNavigate={onNavigate}/>;
}
