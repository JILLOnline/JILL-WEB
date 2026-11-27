import {projectVerifiedConversation}
  from '../../../../shared/custom-order-conversation-view.mjs';
import {customOrderDateTime} from './custom-order-presentation.mjs';

export default function ConversationMessages({order}) {
  const {state,messages}=projectVerifiedConversation(order);
  if(state!=='verified')return null;
  if(messages.length===0)return <s-text color="subdued">
    No messages yet. Request status updates remain in Custom Orders.
  </s-text>;
  return messages.map(event=>(
    <s-box key={event.revision} padding="base"
      background={event.author==='customer'?'subdued':'base'}
      border="base base solid" borderRadius="large">
      <s-stack direction="block" gap="small-200">
        <s-stack direction="inline" gap="small-200"
          alignItems="center" justifyContent="space-between">
          <s-badge tone={event.author==='customer'?'info':'neutral'}>
            {event.author==='customer'?'You':'JILL'}
          </s-badge>
          <s-text color="subdued">
            {customOrderDateTime(event.occurred_at)}
          </s-text>
        </s-stack>
        <s-text>{event.note}</s-text>
      </s-stack>
    </s-box>
  ));
}
