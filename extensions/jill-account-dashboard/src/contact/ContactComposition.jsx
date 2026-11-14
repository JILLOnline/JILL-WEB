import {useState} from 'preact/hooks';
import ContactRequests from '../pages/ContactRequests.jsx';

// Isolated source composition; intentionally absent from the eight-route hub.
// Caller opt-ins never replace signed server ownership or runtime release gates.
export default function ContactComposition({
 enabled=false,threadEnabled=false,replyEnabled=false,onNavigate=()=>{},
}){
 const [drafts,setDrafts]=useState({});
 const connected=enabled===true;
 return <ContactRequests key={connected?'connected':'off'}
  enabled={connected} threadEnabled={connected&&threadEnabled===true}
  replyEnabled={connected&&threadEnabled===true&&replyEnabled===true}
  onNavigate={onNavigate} drafts={drafts} onDraftsChange={setDrafts}/>;
}
