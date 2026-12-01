import {useEffect,useMemo,useState} from 'preact/hooks';
import {loadWorkCustomerCustomOrders}
  from '../../../../shared/customer-custom-orders.mjs';
import {projectCustomerMessageInbox}
  from '../../../../shared/custom-order-message-inbox.mjs';
import ConversationMessages from './ConversationMessages.jsx';
import {customOrderShortId,customOrderDateTime,customOrderTitle}
  from './custom-order-presentation.mjs';
import RequestConversation from './RequestConversation.jsx';

// My JILL customer inbox: one signed-in account, one canonical conversation
// per owned Custom Order. NOT a new account identifier or message store.
export default function Messages({requestedConversation=null,visit=0}){
  const [attempt,setAttempt]=useState(0);
  const [read,setState]=useState({status:'loading',orders:[]});
  // A previous owner's data must disappear even before the next effect runs.
  const state=read.visit===visit && read.target===requestedConversation
    ?read:{status:'loading',orders:[]};
  const [selected,setSelected]=useState(null);
  const [drafts,setDrafts]=useState({});
  useEffect(()=>{
    let active=true;
    setState({status:'loading',orders:[]});
    const sessionToken=typeof shopify!=='undefined'?shopify.sessionToken:null;
    loadWorkCustomerCustomOrders({sessionToken}).then(orders=>{
      const list=projectCustomerMessageInbox(orders);
      if(!active)return;
      // A new authenticated response reauthorizes EVERY displayed ID.
      setDrafts(previous=>Object.fromEntries(
        orders.map(x=>[x.submission_id,previous[x.submission_id]||{}])));
      setSelected(previous=>{
        if(requestedConversation!==null){
          return list.some(item=>item.submission_id===requestedConversation)
            ?requestedConversation:null;
        }
        return list.some(item=>item.submission_id===previous)
          ?previous:(list[0]?.submission_id||null);
      });
      setState({status:'ready',orders,visit,target:requestedConversation});
    }).catch(()=>{
      if(!active)return;
      // Never show stale messages from another signed-in account.
      setDrafts({});setSelected(null);
      setState({status:'error',orders:[],visit,target:requestedConversation});
    });
    return ()=>{active=false};
  },[attempt,requestedConversation,visit]);
  const inbox=useMemo(()=>state.status==='ready'
    ?projectCustomerMessageInbox(state.orders):[],[state]);
  const order=state.orders.find(x=>x.submission_id===selected);
  const current=inbox.find(x=>x.submission_id===selected);
  const unavailable=state.status==='ready'&&requestedConversation!==null&&
    !inbox.some(item=>item.submission_id===requestedConversation);
  return <s-stack direction="block" gap="large">
    <s-section>
      <s-stack direction="block" gap="base">
        <s-heading>Messages</s-heading>
        <s-text color="subdued">
          Your private conversations with JILL about Custom Orders.
          Read and reply using your verified Shopify account.
        </s-text>
        {state.status==='loading'&&<s-stack direction="inline"
          gap="small-200" alignItems="center">
          <s-spinner size="small"/>
          <s-text>Verifying your conversations…</s-text>
        </s-stack>}
        {state.status==='error'&&<s-stack direction="block" gap="small-200">
          <s-banner tone="warning">
            We couldn't verify your messages. No previous account's
            conversations are displayed.
          </s-banner>
          <s-button variant="secondary" onClick={()=>setAttempt(x=>x+1)}>
            Try again
          </s-button>
        </s-stack>}
        {unavailable&&<s-banner tone="warning">This conversation is unavailable for this account.</s-banner>}
        {state.status==='ready'&&!unavailable&&inbox.length===0&&
          <s-box padding="base" background="subdued" borderRadius="large">
            <s-stack direction="block" gap="small-300">
              <s-heading>No conversations yet</s-heading>
              <s-text>Verified Custom Order conversations will appear here.</s-text>
              <s-text color="subdued">
                Guest requests aren't attached to your account by email alone.
              </s-text>
            </s-stack>
          </s-box>}
        {state.status==='ready'&&!unavailable&&inbox.length>0&&<>
          <s-stack direction="inline" justifyContent="space-between"
            alignItems="center">
            <s-text color="subdued">
              {inbox.length} {inbox.length===1?'request thread':'request threads'}
              {' · '}Unread counts are not available.
            </s-text>
            <s-button variant="secondary" onClick={()=>setAttempt(x=>x+1)}>
              Refresh messages
            </s-button>
          </s-stack>
          <s-grid gridTemplateColumns="minmax(0, 1fr) minmax(0, 1.6fr)"
            gap="base">
            <s-box padding="base" background="subdued" borderRadius="large">
              <s-stack direction="block" gap="small-300">
                <s-heading>Conversations</s-heading>
                {inbox.map(item=>{
                  const source=state.orders.find(o=>
                    o.submission_id===item.submission_id);
                  return <s-button key={item.submission_id}
                    variant={selected===item.submission_id?'primary':'secondary'}
                    onClick={()=>setSelected(item.submission_id)}>
                    {customOrderShortId(item.submission_id)} ·
                    {' '}{customOrderTitle(source?.summary)}
                    {item.timeline_version===1?' · Legacy request history'
                      :item.last_message?' · '+(item.last_message.author==='customer'
                      ?'You':'JILL')+' replied':' · No messages yet'}
                  </s-button>;
                })}
              </s-stack>
            </s-box>
            <s-box padding="base" background="base" borderRadius="large"
              border="base base solid">
              {order&&current?<s-stack direction="block" gap="base">
                <s-heading>{customOrderTitle(order.summary)}</s-heading>
                <s-text color="subdued">
                  {customOrderShortId(order.submission_id)}
                  {' · '}Last request activity: {customOrderDateTime(order.updated_at)}
                </s-text>
                <s-divider/>
                <s-heading>Conversation</s-heading>
                {order.timeline_version!==2?<s-banner tone="info">
                  This older request has status history only.
                  A verified conversation is not available here yet.
                </s-banner>:<ConversationMessages order={order}/>}
                <s-divider/>
                <RequestConversation order={order}
                  draft={drafts[order.submission_id]||{}}
                  onDraftChange={change=>setDrafts(previous=>
                    Object.hasOwn(previous,order.submission_id)
                      ?{...previous,[order.submission_id]:{
                        ...previous[order.submission_id],...change}}:previous)}
                  onRefresh={()=>setAttempt(x=>x+1)}/>
              </s-stack>:<s-text color="subdued">
                Choose a verified request to view its conversation.
              </s-text>}
            </s-box>
          </s-grid>
        </>}
      </s-stack>
    </s-section>
  </s-stack>;
}
