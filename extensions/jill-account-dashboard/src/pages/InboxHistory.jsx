import {useState} from 'preact/hooks';
import {customOrderDateTime} from './custom-order-presentation.mjs';

const RECENT_MESSAGES = 4;

export default function InboxHistory({messages,heading}){
 const [expanded,setExpanded]=useState(false);
 const hasEarlier=messages.length>RECENT_MESSAGES;
 const visible=expanded?messages:messages.slice(-RECENT_MESSAGES);
 if(!messages.length)return null;

 return <s-stack direction="block" gap="small-200">
  {(heading||hasEarlier)&&<s-stack direction="inline" gap="small-200" alignItems="center"
    justifyContent={heading?'space-between':'end'}>
   {heading&&<s-heading>{heading}</s-heading>}
   {hasEarlier&&<s-button variant="secondary" onClick={()=>setExpanded(previous=>!previous)}>
    {expanded?'Show recent messages':`Show earlier messages (${messages.length-RECENT_MESSAGES})`}
   </s-button>}
  </s-stack>}
  <s-scroll-box maxBlockSize="340px" accessibilityLabel="Conversation message history">
   <s-stack direction="block" gap="small-200">
    {visible.map(message=><s-stack key={message.id} direction="inline"
     justifyContent={message.author==='customer'?'end':'start'}>
     <s-box padding="small-100 base" maxInlineSize="92%"
      background={message.author==='customer'?'subdued':'base'}
      border="base base solid" borderRadius="large">
      <s-stack direction="block" gap="small-200">
       <s-stack direction="inline" gap="small-100" alignItems="center">
        {message.author&&<s-text type="strong" tone={message.author==='customer'?'custom':'neutral'}>{message.author==='customer'?'You':'JILL'}</s-text>}
        <s-text color="subdued">{customOrderDateTime(message.at)}</s-text>
       </s-stack>
       <s-text>{message.text}</s-text>
      </s-stack>
     </s-box>
    </s-stack>)}
   </s-stack>
  </s-scroll-box>
 </s-stack>;
}
