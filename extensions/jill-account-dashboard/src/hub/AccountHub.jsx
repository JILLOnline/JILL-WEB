import {useEffect, useState} from 'preact/hooks';
import {canonicalRoute, routeFromEntry, extensionRoute, activityTargetFromEntry} from './routes.mjs';
import Overview from '../pages/Overview.jsx';
import CustomOrders from '../pages/CustomOrders.jsx';
import Messages,{UnifiedMessages} from '../pages/Messages.jsx';
import Requests from '../pages/Requests.jsx';
import Notifications,{requestNotifications,useNotificationPreferences} from '../pages/Notifications.jsx';
import {useWorkRequestActivity} from '../pages/useWorkRequestActivity.mjs';
import ContactRequests from '../pages/ContactRequests.jsx';
import Settings from '../pages/Settings.jsx';

const LEGACY_ACTIVITY=['custom-orders','contact-requests'];
function routeFor(route,unified){
  if(['celebrations','saved'].includes(route))return 'settings';
  if(['notifications','rewards','coupons'].includes(route))return 'overview';
  if(unified&&LEGACY_ACTIVITY.includes(route))return 'requests';
  return !unified&&route==='requests'?'custom-orders':route;
}
const sections=[['overview','Dashboard'],['requests','Requests'],['messages','Inbox']];
// The hub is the one Shopify full-page entrypoint. Screen owners and native
// Shopify account navigation remain unchanged; styling uses platform components.
export default function AccountHub({accountState = null, onRetryVerification = null, workContactPreview = false}) {
  const unified=workContactPreview===true;
  const [requestTarget,setRequestTarget]=useState(()=>typeof navigation==='undefined'?
    null:activityTargetFromEntry(navigation.currentEntry));
  const [route, setRoute] = useState(() => {
    if (typeof navigation === 'undefined') return 'overview';
    return routeFromEntry(navigation.currentEntry);
  });

  // Shared in-memory reply ledger: uncertain delivery op IDs survive screen
  // navigation, but are never stored in a URL, cookie or second database.
  const [conversationDrafts,setConversationDrafts]=useState({});
  // Contact replies have their own ticket-scoped ledger; a fresh signed
  // Contact list re-authorizes it whenever the screen is mounted.
  const [contactDrafts,setContactDrafts]=useState({});
  const [messageRequestTarget,setMessageRequestTarget]=useState(()=>typeof navigation==='undefined'?
    null:activityTargetFromEntry(navigation.currentEntry));
  const [customOrderTarget,setCustomOrderTarget]=useState(null);
  const activity=useWorkRequestActivity({onDraftsChange:setConversationDrafts,
    onContactDraftsChange:setContactDrafts,enabled:unified&&Boolean(accountState?.scope)});
  const notifications=useNotificationPreferences(unified?accountState?.scope:null);
  const events=requestNotifications(activity).filter(event=>!notifications.cleared.has(event.id));
  const fullActivity=activity.orders&&activity.tickets&&activity.tickets.every(ticket=>ticket.activity!==undefined);
  const unreadEvents=fullActivity&&notifications.loaded
    ?events.filter(event=>!notifications.read.has(event.id)):[];
  const unreadByRoute={requests:new Map(),messages:new Map()};
  for(const event of unreadEvents){
    const rows=unreadByRoute[event.route];
    const ids=rows.get(event.request)??[];
    ids.push(event.id);
    rows.set(event.request,ids);
  }
  const readItem=(route,id,through)=>notifications.update(unreadEvents.filter(event=>
    event.route===route&&event.request===id&&Date.parse(event.at)<=through).map(event=>event.id));
  const unread=unreadEvents.length;

  useEffect(() => {
    if (typeof navigation === 'undefined' || !navigation.addEventListener) return;
    const onChange = () => {
      const entry=navigation.currentEntry;
      const next=routeFromEntry(entry);
      const target=activityTargetFromEntry(entry);
      if(target){
        if(next==='messages')setMessageRequestTarget(target);
        else setRequestTarget(target);
      }
      setRoute(next);
    };
    navigation.addEventListener('currententrychange', onChange);
    return () => navigation.removeEventListener('currententrychange', onChange);
  }, []);

  const onNavigate = (nextRoute,{submissionId}={}) => {
    const id = routeFor(canonicalRoute(nextRoute),unified);
    setRequestTarget(id==='requests'&&typeof submissionId==='string'?submissionId:null);
    // Selection hint only; Messages independently verifies account ownership.
    setMessageRequestTarget(id==='messages'&&typeof submissionId==='string'
      ?submissionId:null);
    setCustomOrderTarget(id==='custom-orders'&&typeof submissionId==='string'
      ?submissionId:null);
    setRoute(id);
    if (typeof navigation !== 'undefined' && navigation.navigate) {
      try {
        const result = navigation.navigate(extensionRoute(id));
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch {
        // Never break in-page tabs if Shopify history is unavailable.
      }
    }
  };

  const screen = {
    overview: <Overview />,
    requests: <Requests requestedId={requestTarget} activity={activity} onNavigate={onNavigate}
      unread={unreadByRoute.requests} onRead={(id,through)=>readItem('requests',id,through)}/>,
    'custom-orders': <CustomOrders onNavigate={onNavigate}
      requestedSubmissionId={customOrderTarget}
      drafts={conversationDrafts} onDraftsChange={setConversationDrafts} />,
    'contact-requests': <ContactRequests enabled={workContactPreview === true}
      threadEnabled={workContactPreview === true} replyEnabled={workContactPreview === true}
      onNavigate={onNavigate}
      drafts={contactDrafts} onDraftsChange={setContactDrafts} />,
    messages: unified?<UnifiedMessages requestedId={messageRequestTarget} onNavigate={onNavigate} activity={activity}
      unread={unreadByRoute.messages} onRead={(id,through)=>readItem('messages',id,through)}
      drafts={conversationDrafts} onDraftsChange={setConversationDrafts}
      contactDrafts={contactDrafts} onContactDraftsChange={setContactDrafts}/>:
      <Messages requestedSubmissionId={messageRequestTarget}
      onNavigate={onNavigate} drafts={conversationDrafts} onDraftsChange={setConversationDrafts} />,
    settings: <Settings />,
  }[routeFor(canonicalRoute(route),unified)];

  // Loading/unverified Shopify principal must not mount account-owned
  // screens, even if the previous hub instance is still in memory.
  const guardedScreen=accountState?.status==='ready'?screen:null;
  const activeRoute=routeFor(canonicalRoute(route),unified);
  const ready=accountState?.status==='ready';
  const activeSection=activeRoute==='custom-orders'||activeRoute==='contact-requests'?'requests':activeRoute;
  const heading=activeSection==='settings'?'Settings':
    sections.find(([id])=>id===activeSection)?.[1]??'Dashboard';
  return (
    <s-page heading={heading} inlineSize="large">
      {ready&&unified&&notifications.loaded&&<>
        <s-button slot="secondary-actions" variant={unread?'primary':'secondary'}
          accessibilityLabel={unread>0?`Notifications, ${unread} unread`:'Notifications'}
          commandFor="jill-notifications" command="--toggle">
          {'🔔'}{unread>0?' '+String(unread):''}
        </s-button>
        <s-popover id="jill-notifications" inlineSize="300px" maxInlineSize="100%">
          <Notifications activity={activity} events={events} read={notifications.read}
            onRead={ids=>notifications.update(ids)} onClear={ids=>notifications.update(ids,true)}
            onNavigate={onNavigate}/>
        </s-popover>
      </>}
      <s-stack accessibilityLabel="My JILL navigation" direction="block">
        <s-stack direction="inline" gap="small-200">
          {sections.map(([id,label])=>{
            const count=unreadEvents.filter(event=>event.route===id).length;
            return <s-button key={id} variant={count||activeSection===id?'primary':'secondary'}
              accessibilityLabel={count?label+', '+count+' unread':label}
              onClick={()=>onNavigate(id)}>{count?label+' ('+count+')':label}</s-button>;
          })}
        </s-stack>
      </s-stack>
      {accountState?.status === 'loading' && (
        <s-section>
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-spinner size="small"/>
            <s-text color="subdued">Loading your account…</s-text>
          </s-stack>
        </s-section>
      )}
      {accountState?.status === 'error' && (
        <s-section>
          <s-stack direction="block" gap="small-200">
            <s-banner tone="critical">
              We couldn't verify your Shopify account. For your privacy,
              your request history and messages are hidden until sign-in
              is verified. No points or coupons were changed.
            </s-banner>
            {typeof onRetryVerification==='function'&&
              <s-button variant="secondary" onClick={onRetryVerification}>
                Try verifying again
              </s-button>}
          </s-stack>
        </s-section>
      )}
      {guardedScreen}
    </s-page>
  );
}
