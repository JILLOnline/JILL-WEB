import {useEffect,useMemo,useState} from 'preact/hooks';
import {loadWorkCustomerConversationState}
  from '../../../../shared/customer-custom-orders.mjs';
import {projectCustomerMessageInbox}
  from '../../../../shared/custom-order-message-inbox.mjs';
import {projectVerifiedConversation}
  from '../../../../shared/custom-order-conversation-view.mjs';
import {selectOwnedMessageRequest,retainOwnedMessageDrafts,updateOwnedMessageDraft,
  filterOwnedMessageThreads,MYJILL_MESSAGE_FILTERS}
  from '../../../../shared/customer-message-selection.mjs';
import {customOrderShortId,customOrderDateTime,customOrderTitle,customOrderNextStep,
  customOrderReadRecovery}
  from './custom-order-presentation.mjs';
import ContactThread from './ContactThread.jsx';
import InboxHistory from './InboxHistory.jsx';
import {updateOwnedContactDraft} from '../../../../shared/customer-contact-draft-ledger.mjs';
import {REQUEST_TYPES,requestTypeLabel,requestTypeTone,requestTypeIcon} from './useWorkRequestActivity.mjs';
import RequestConversation from './RequestConversation.jsx';

// My JILL customer inbox: one signed-in account, one canonical conversation
// per owned Custom Order. NOT a new account identifier or message store.
export default function Messages({requestedSubmissionId=null,drafts,onDraftsChange,onNavigate}){
  const [attempt,setAttempt]=useState(0);
  const [recovery,setRecovery]=useState('');
  const [state,setState]=useState({status:'loading',orders:[],replyEnabled:false});
  const [selected,setSelected]=useState(null);
  const [filter,setFilter]=useState('all');
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    // A signed navigation hint must not be hidden by the previous
    // Active/Finished filter. Open the full verified list first, then
    // select only if the freshly authenticated account actually owns it.
    if(requestedSubmissionId!==null)setFilter('all');
    setState({status:'loading',orders:[],replyEnabled:false});
    setRecovery('');
    const sessionToken=typeof shopify!=='undefined'?shopify.sessionToken:null;
    loadWorkCustomerConversationState({sessionToken,signal:controller.signal}).then(({orders,replyEnabled})=>{
      const list=projectCustomerMessageInbox(orders);
      if(!active)return;
      // A new authenticated response reauthorizes EVERY displayed ID.
      onDraftsChange(previous=>retainOwnedMessageDrafts(previous,orders));
      // Reject foreign hints; only freshly authenticated IDs are selectable.
      setSelected(previous=>selectOwnedMessageRequest(list,{
        requestedId:requestedSubmissionId,previousId:previous,
      }));
      setState({status:'ready',orders,replyEnabled});
    }).catch(error=>{
      if(!active)return;
      // Never show stale messages from another signed-in account.
      onDraftsChange({});setSelected(null);
      setState({status:'error',orders:[],replyEnabled:false});
      setRecovery(customOrderReadRecovery(error));
    });
    return ()=>{active=false;controller.abort();};
  },[attempt,requestedSubmissionId]);
  const inbox=useMemo(()=>state.status==='ready'
    ?projectCustomerMessageInbox(state.orders):[],[state]);
  const availableThreads=inbox.filter(item=>item.timeline_version===2).length;
  const visibleInbox=useMemo(()=>filterOwnedMessageThreads(inbox,filter),[inbox,filter]);
  const currentSelection=visibleInbox.some(x=>x.submission_id===selected)
    ?selected:visibleInbox[0]?.submission_id??null;
  const order=state.orders.find(x=>x.submission_id===currentSelection);
  const current=visibleInbox.find(x=>x.submission_id===currentSelection);
  const visibleConversation=order&&current?projectVerifiedConversation(order):null;
  const refreshButton=<s-button variant="secondary" onClick={()=>setAttempt(x=>x+1)}>
    Refresh messages
  </s-button>;
  return <s-stack direction="block" gap="large">
    <s-section>
      <s-stack direction="block" gap="small-300">
        <s-heading>Messages</s-heading>
        <s-text color="subdued">
          Your verified Custom Orders and messages with JILL.
          {state.status==='ready'&&state.replyEnabled
            ?' Secure replies are available for eligible conversations.'
            :' You can review available messages here. Replies are not available yet.'}
        </s-text>
        {state.status==='loading'&&<s-stack direction="inline"
          gap="small-200" alignItems="center">
          <s-spinner size="small"/>
          <s-text>Checking your verified Custom Orders…</s-text>
        </s-stack>}
        {state.status==='error'&&<s-stack direction="block" gap="small-200">
          <s-banner tone="warning">
            We couldn't verify your messages. No previous account's
            conversations are displayed.
            {recovery&&` ${recovery}`}
          </s-banner>
          <s-button variant="secondary" onClick={()=>setAttempt(x=>x+1)}>
            Try again
          </s-button>
        </s-stack>}
        {state.status==='ready'&&inbox.length===0&&
          <s-box padding="small-300" background="subdued" borderRadius="base">
            <s-stack direction="block" gap="small-300">
              <s-heading>Nothing in your inbox yet</s-heading>
              <s-text>When a Custom Order is linked to your account, you can find its messages here.</s-text>
              <s-text color="subdued">
                Guest requests aren't attached to your account by email alone.
              </s-text>
              <s-stack direction="inline" gap="small-200">
                <s-button variant="secondary" onClick={()=>onNavigate?.('custom-orders')}>
                  View Custom Orders
                </s-button>
                {refreshButton}
              </s-stack>
            </s-stack>
          </s-box>}
        {state.status==='ready'&&inbox.length>0&&<>
          {availableThreads===0&&<s-banner tone="info">
            Secure conversations are not yet available for these requests.
            Tracking history remains available in Custom Orders.
          </s-banner>}
          {availableThreads>0&&!state.replyEnabled&&<s-banner tone="info">
            Verified conversation history is available to read.
            You can read your conversation history here. Replying from My JILL isn't available yet.
          </s-banner>}
          <s-stack direction="inline" justifyContent="space-between"
            alignItems="center">
            <s-text color="subdued">
              {inbox.length} verified {inbox.length===1?'request':'requests'}
              {' · '}{availableThreads} secure {availableThreads===1?'thread':'threads'} available
              {' · '}Unread counts are not available.
            </s-text>
            {refreshButton}
          </s-stack>
          <s-grid gridTemplateColumns="minmax(0, 1fr)"
            gap="small-300">
            <s-box padding="small-300" background="subdued" borderRadius="base">
              <s-stack direction="block" gap="small-300">
                <s-heading>Requests & conversations</s-heading>
                <s-select label="Show conversations" value={filter}
                  onChange={event=>{
                    const next=event.currentTarget.value;
                    setFilter(next);
                    setSelected(previous=>selectOwnedMessageRequest(
                      filterOwnedMessageThreads(inbox,next),{previousId:previous}));
                  }}>
                  {MYJILL_MESSAGE_FILTERS.map(option=>
                    <s-option key={option.id} value={option.id}>{option.label}</s-option>)}
                </s-select>
                {visibleInbox.length===0&&<s-text color="subdued">
                  No verified conversations match this filter.
                </s-text>}
                {visibleInbox.length>0&&<s-select label="Choose a verified conversation"
                  value={currentSelection??''}
                  onChange={event=>setSelected(
                    selectOwnedMessageRequest(visibleInbox,{
                      requestedId:event.currentTarget.value,
                      previousId:selected,
                    })
                  )}>
                  {visibleInbox.map(item=>{
                    const source=state.orders.find(o=>
                      o.submission_id===item.submission_id);
                    return <s-option key={item.submission_id}
                      value={item.submission_id}>
                      {customOrderShortId(item.submission_id)} ·
                      {' '}{customOrderTitle(source?.summary)}
                      {item.timeline_version===1?' · Status history only'
                        :item.last_message?' · '+(item.last_message.author==='customer'
                        ?'You':'JILL')+' replied':' · No messages yet'}
                    </s-option>;
                  })}
                </s-select>}
                <s-text color="subdued">
                  Showing {visibleInbox.length} of {inbox.length} verified requests.
                  Select a signed-in request to read its conversation.
                </s-text>
              </s-stack>
            </s-box>
            <s-box padding="small-300" background="base" borderRadius="base"
              border="base base solid">
              {order&&current?<s-stack direction="block" gap="small-300">
                <s-heading>{customOrderTitle(order.summary)}</s-heading>
                <s-text color="subdued">
                  {customOrderShortId(order.submission_id)}
                  {' · '}Last request activity: {customOrderDateTime(order.updated_at)}
                </s-text>
                <s-box padding="small-300" background="subdued" borderRadius="base">
                  <s-stack direction="block" gap="small-200">
                    <s-text type="strong">{customOrderNextStep(order.status).heading}</s-text>
                    <s-text color="subdued">{customOrderNextStep(order.status).text}</s-text>
                  </s-stack>
                </s-box>
                <s-button variant="secondary"
                  onClick={()=>onNavigate?.('custom-orders',{
                    submissionId:order.submission_id,
                  })}>
                  Track this request
                </s-button>
                <s-divider/>
                <s-heading>Conversation</s-heading>
                {order.timeline_version!==2?<s-stack direction="block" gap="small-200">
                  <s-banner tone="info">
                    Earlier request updates appear below when available.
                  </s-banner>
                  <s-button variant="secondary" onClick={()=>onNavigate?.('custom-orders')}>
                    View tracking in Custom Orders
                  </s-button>
                </s-stack>:visibleConversation?.messages.length===0?
                  <s-text color="subdued">
                    No messages yet. Request status updates remain in Custom Orders.
                  </s-text>:null}
                <OrderThreadHistory order={order} messages={visibleConversation?.messages}/>
                <s-divider/>
                <RequestConversation order={order} key={order.submission_id}
                  replyEnabled={state.replyEnabled}
                  draft={drafts[order.submission_id]||{}}
                  onDraftChange={(change,meta)=>onDraftsChange(previous=>
                    updateOwnedMessageDraft(previous,order.submission_id,change,meta))}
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

export function UnifiedMessages({requestedId,onNavigate,drafts,onDraftsChange,unread,onRead,
 contactDrafts,onContactDraftsChange,activity}){
 const {loading,orders,tickets,rows,replyEnabled,refresh}=activity;
 const [filter,setFilter]=useState('all');
 const [selection,setSelection]=useState(null);
 const [showAll,setShowAll]=useState(false);
 useEffect(()=>{
  setSelection(requestedId??null);
  if(requestedId)setFilter('all');
 },[requestedId]);
 const visible=rows.filter(row=>filter==='all'||row.type===filter);
 const current=visible.find(row=>row.id===selection);
 const initialRows=visible.slice(0,6);
 useEffect(()=>{
  if(loading||!current?.order)return;
  const replies=current.order.timeline.filter(event=>event.kind==='merchant_message'&&event.author==='jill'&&event.note.trim());
  if(replies.length)onRead(current.id,Math.max(...replies.map(event=>Date.parse(event.occurred_at))));
 },[loading,current,onRead]);
 const conversationRows=showAll?visible:visible.filter(row=>initialRows.includes(row)||row===current||unread.has(row.id));
 return <s-section>
  <s-stack direction="block" gap="small-300">
   {loading&&<s-stack direction="inline" gap="small-200">
    <s-spinner size="small"/><s-text>Checking your conversations…</s-text>
   </s-stack>}
   {!loading&&<>
    {(!orders||!tickets)&&<s-banner tone="warning">
     {!orders&&!tickets?'We couldn’t verify your conversations.':
      !orders?'Event and Custom Order conversations are temporarily unavailable.':
      'Contact Us conversations are temporarily unavailable.'}
    </s-banner>}
    <s-query-container>
    <s-grid gridTemplateColumns="@container (inline-size >= 620px) 'minmax(210px, 34%) minmax(0, 1fr)', 1fr" gap="base" alignItems="start">
     <s-box border="base base solid" borderRadius="large" padding="base">
     <s-stack direction="block" gap="small-200">
      {rows.length>0&&<s-select label="Conversations" value={filter}
        onChange={event=>{setFilter(event.currentTarget.value);setShowAll(false);}}>
        {[['all','All conversations'],...REQUEST_TYPES].map(([id,label])=>
         <s-option key={id} value={id}>{label}</s-option>)}
      </s-select>}
      {visible.length===0&&(orders||tickets)&&
       <s-text>{rows.length?'No matches.':'No conversations yet.'}</s-text>}
      {conversationRows.length>0&&<s-scroll-box maxBlockSize={showAll?'560px':'360px'} accessibilityLabel="Conversation list">
       <s-stack direction="block" gap="small-100">
        {conversationRows.map(row=><s-clickable key={row.id} inlineSize="100%"
          padding="small-100 base" border="base base solid" borderRadius="max"
          background={row.id===current?.id?'subdued':'transparent'}
          accessibilityLabel={row.title+' · '+requestTypeLabel(row.type)+(row.id===current?.id?' · Current conversation':'')}
          onClick={()=>setSelection(row.id)}>
          <s-grid gridTemplateColumns="minmax(0, 1fr) auto" gap="small-200" alignItems="center">
           <s-stack direction="inline" gap="small-100" alignItems="center">
            <s-text type="strong" tone={unread.has(row.id)?'custom':'neutral'}>{row.title}</s-text>
            {unread.has(row.id)&&<s-badge tone="info">{unread.get(row.id).length} new</s-badge>}
           </s-stack>
           <ConversationTypePill type={row.type}/>
          </s-grid>
        </s-clickable>)}
       </s-stack>
      </s-scroll-box>}
      <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="end">
       {(showAll||visible.length>conversationRows.length)&&<s-button variant="secondary" onClick={()=>setShowAll(previous=>!previous)}>
        {showAll?'Show fewer conversations':`Show all conversations (${visible.length})`}
       </s-button>}
       <s-button variant="secondary" onClick={refresh}>Refresh inbox</s-button>
      </s-stack>
     </s-stack>
     </s-box>
     <s-box background="base" padding="base" border="base base solid" borderRadius="large">
      {current?<s-stack direction="block" gap="base">
       <s-box background="subdued" padding="base" borderRadius="base">
        <s-grid inlineSize="100%" gridTemplateColumns="minmax(0, 1fr) auto" gap="small-300" alignItems="start">
         <s-stack direction="block" gap="small-200">
          <s-stack direction="inline" gap="small-200" alignItems="center"><s-icon type="chat" tone="custom"/><s-heading>{current.title}</s-heading></s-stack>
          <s-stack direction="inline" gap="small-200" alignItems="center">
           <ConversationTypePill type={current.type}/>
           <s-badge tone={current.status.tone}>{current.status.label}</s-badge>
          </s-stack>
         </s-stack>
         <s-button variant="secondary" onClick={()=>onNavigate('requests',{submissionId:current.id})}>
           View request
         </s-button>
        </s-grid>
       </s-box>
       {current.order?<OrderInboxThread key={current.id} order={current.order}
        replyEnabled={replyEnabled} draft={drafts[current.id]??{}}
        onDraftChange={(change,meta)=>onDraftsChange(previous=>
         updateOwnedMessageDraft(previous,current.id,change,meta))}
        onRefresh={refresh}/>:<ContactThread key={current.id} ticketId={current.id}
        onSeen={through=>onRead(current.id,through)}
        enabled={true} initiallyOpen={true} readOnlyFallback={true} v2Enabled={Object.hasOwn(contactDrafts,current.id)}
        draft={contactDrafts[current.id]??{}}
        onDraftChange={(change,meta)=>onContactDraftsChange(previous=>
         updateOwnedContactDraft(previous,current.id,change,meta))}/>}
      </s-stack>:visible.length>0?<s-text>Select a conversation to read it here.</s-text>:null}
     </s-box>
    </s-grid>
    </s-query-container>
   </>}
  </s-stack>
 </s-section>;
}

function ConversationTypePill({type}){
 const tone=requestTypeTone(type);
 return <s-box background="subdued" borderRadius="max" padding="small-200 small-100">
  <s-stack direction="inline" gap="small-100" alignItems="center">
   <s-icon type={requestTypeIcon(type)} tone={tone}/>
   <s-text tone={tone}>{requestTypeLabel(type)}</s-text>
  </s-stack>
 </s-box>;
}

function OrderInboxThread({order,replyEnabled,...composer}){
 const conversation=projectVerifiedConversation(order);
 return <>
  <OrderThreadHistory order={order} messages={conversation.messages}/>
  {order.timeline_version===2&&conversation.messages.length===0&&<s-text>No messages yet.</s-text>}
  {order.timeline_version===2&&<s-box background="subdued" padding="base" borderRadius="base">
   <RequestConversation order={order} replyEnabled={replyEnabled} compact {...composer}/>
  </s-box>}
 </>;
}

function OrderThreadHistory({order,messages=[]}){
 const legacy=order.timeline_version!==2;
 const notes=legacy?order.timeline.filter(event=>event.note.trim()).map((event,index)=>({
  ...event,revision:index,
 })):messages;
 if(legacy&&notes.length===0)return <s-text>Only tracking is available for this older request.</s-text>;
 return <>
  {legacy&&<>
   <s-heading>Earlier updates</s-heading>
   <s-text color="subdued">Replies are unavailable for this older request.</s-text>
  </>}
  <InboxHistory key={order.submission_id} messages={notes.map(event=>({
   id:event.revision,author:legacy?null:event.author,at:event.occurred_at,text:event.note,
  }))}/>
 </>;
}
