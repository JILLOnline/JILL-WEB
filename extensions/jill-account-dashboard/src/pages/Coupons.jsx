import {useEffect, useState} from 'preact/hooks';
import {loadPersonalCoupons,loadPublicPromotionCatalog} from '../../../../shared/customer-coupons.mjs';
import {
  discountCartUrl,loadCustomerAccountStorefront,REWARDS_REFRESH_MS,
} from '../../../../shared/rewards.mjs';
import WalletPill from '../rewards/WalletPill.jsx';

// Canonical My JILL Coupons screen: one authenticated wallet, one public
// promotion feed, and one optional no-code upcoming view.
// A failed refresh retains confirmed data but never retains an actionable link.
const loading = {status:'loading',items:[],stale:false};
const couponStatuses={
  used:{label:'Used',tone:'neutral'},
  expired:{label:'Expired',tone:'warning'},
  revoked:{label:'Revoked',tone:'critical'},
};
function dateLabel(value) {
  const time = Date.parse(String(value || ''));
  return Number.isFinite(time)
    ? new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(new Date(time))
    : '';
}
function formatUSD(value) {
  return Number(value).toLocaleString(undefined,{style:'currency',currency:'USD',maximumFractionDigits:2});
}
function CouponRow({item,kind,store,canUse}) {
  const upcoming=kind==='upcoming';
  const personal=kind==='wallet';
  const actionable=!upcoming&&(!personal||item.status==='active');
  const usable=canUse&&actionable&&(!personal||Date.parse(item.expiresAt)>Date.now());
  const status=personal?couponStatuses[item.status]:null;
  const expires=personal?item.expiresAt:item.endsAt;
  const title=upcoming?item.title:personal
    ? (item.value===null?'JILL Rewards coupon':'$'+item.value+' OFF')
    : item.summary;
  const terms=[
    upcoming&&item.summary,
    personal&&item.status!=='revoked'&&item.points+' pts redeemed',
    personal&&item.minimum!==null&&formatUSD(item.minimum)+' minimum',
    !personal&&!upcoming&&item.details!==item.summary&&item.details,
    upcoming&&'Starts '+dateLabel(item.startsAt),
    expires&&'Expires '+dateLabel(expires),
  ].filter(Boolean).join(' · ');

  return <s-box padding="small-100 base" borderRadius="base" border="base base solid" background={upcoming?'subdued':undefined}>
    <s-grid gridTemplateColumns={actionable||status?'minmax(0, 1fr) auto':'minmax(0, 1fr)'} gap="small-200" alignItems="center">
      <s-stack direction="block" gap="small-200">
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-text type="strong" tone={usable||upcoming?'custom':'neutral'}>{title}</s-text>
          {actionable&&<WalletPill>{item.code}</WalletPill>}
        </s-stack>
        {terms&&<s-text color="subdued">{terms}</s-text>}
      </s-stack>
      {status&&<WalletPill tone={status.tone}>{status.label}</WalletPill>}
      {actionable&&(usable
        ? <s-button variant={personal?'primary':'secondary'} href={discountCartUrl(store,item.code)}>{personal?'Use Now':'Use Offer'}</s-button>
        : <s-text color="subdued">Unavailable</s-text>)}
    </s-grid>
  </s-box>;
}
function CouponFeed({title,feed,kind,store,emptyLabel,showHeading=false,inSection=false}) {
  const publicError=kind==='upcoming' ? 'Upcoming offers are temporarily unavailable.' :
    'Current storewide offers are temporarily unavailable.';
  const content=(
      <s-stack direction="block" gap="small-200">
        {feed.status==='loading' && (
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-spinner size="small"/>
            <s-text color="subdued">Loading {title.toLowerCase()}…</s-text>
          </s-stack>
        )}
        {feed.status==='error' && <s-banner tone="critical">
          {kind==='wallet' ? "We couldn't verify your personal coupons. Refresh to try again." : publicError}
        </s-banner>}
        {feed.status==='ready' && feed.stale && (
          <s-banner tone="warning">
            Your last confirmed {title.toLowerCase()} are shown, but couldn't be refreshed.
            {kind!=='upcoming'&&' Coupon links are disabled until Shopify verifies them again.'}
          </s-banner>
        )}
        {feed.status==='ready' && !feed.items.length && !feed.stale &&
          <s-text color="subdued">{emptyLabel}</s-text>}
        {feed.status==='ready' && feed.items.map((item)=>(
          <CouponRow key={kind==='upcoming' ? item.title+'-'+item.startsAt : item.code}
            item={item} kind={kind} store={store}
            canUse={Boolean(store)&&!feed.stale}/>
        ))}
      </s-stack>
  );
  return inSection?content:<s-section heading={showHeading?title:undefined}>{content}</s-section>;
}
export default function Coupons({onNavigate,walletSummary,walletRevision=0}) {
  const [view,setView]=useState('ready');
  const [wallet,setWallet]=useState(loading);
  const [publicOffers,setPublicOffers]=useState(loading);
  const [upcomingOffers,setUpcomingOffers]=useState(loading);
  const [store,setStore]=useState('');
  const [storeError,setStoreError]=useState(false);
  useEffect(()=>{
    let active=true;
    let walletBusy=false;
    let publicBusy=false;
    loadCustomerAccountStorefront()
      .then((origin)=>{if(active){setStore(origin);setStoreError(false);}})
      .catch(()=>{if(active){setStore('');setStoreError(true);}});
    const refreshWallet=async()=>{
      if(walletBusy)return;
      walletBusy=true;
      try {
        const items=await loadPersonalCoupons();
        if(active)setWallet({status:'ready',items,stale:false});
      } catch {
        if(active)setWallet((previous)=>previous.status==='ready'
          ? {...previous,stale:true} : {status:'error',items:[],stale:false});
      } finally {walletBusy=false;}
    };
    const refreshPublic=async()=>{
      if(publicBusy)return;
      publicBusy=true;
      try {
        const {offers,upcoming,upcomingError}=await loadPublicPromotionCatalog();
        if(!active)return;
        setPublicOffers({status:'ready',items:offers,stale:false});
        setUpcomingOffers(upcomingError
          ? {status:'error',items:[],stale:false}
          : {status:'ready',items:upcoming,stale:false});
      } catch {
        if(!active)return;
        const staleOrError=(previous)=>previous.status==='ready'
          ? {...previous,stale:true} : {status:'error',items:[],stale:false};
        setPublicOffers(staleOrError);
        setUpcomingOffers(staleOrError);
      } finally {publicBusy=false;}
    };
    refreshWallet();
    refreshPublic();
    const timer=setInterval(()=>{
      refreshWallet();
      refreshPublic();
    },REWARDS_REFRESH_MS);
    return ()=>{active=false;clearInterval(timer);};
  },[walletRevision]);

  const views={
    ready:{
      title:'Ready coupons',kind:'wallet',
      feed:{...wallet,items:wallet.items.filter(item=>item.status==='active')},
      emptyLabel:'No rewards coupons are ready to use.',
    },
    history:{
      title:'Coupon history',kind:'wallet',
      feed:{...wallet,items:wallet.items.filter(item=>item.status!=='active')},
      emptyLabel:'No used, expired or revoked coupons yet.',
    },
    offers:{title:'Storewide offers',kind:'public',feed:publicOffers,
      emptyLabel:'No verified storewide offers are available.'},
    upcoming:{title:'Upcoming offers',kind:'upcoming',feed:upcomingOffers,
      emptyLabel:'No upcoming offers have been announced.'},
  };
  if(walletSummary)return <s-stack direction="block" gap="base">
    {storeError&&<s-banner tone="critical">Shopify storefront identity is unavailable. Coupon links are disabled.</s-banner>}
    <s-query-container>
      <s-grid gridTemplateColumns="@container (inline-size >= 720px) 'minmax(0, 1fr) minmax(0, 1.15fr)', minmax(0, 1fr)"
        gap="base" alignItems="start">
        {walletSummary}
        <CouponFeed {...views.ready} store={store} showHeading/>
      </s-grid>
    </s-query-container>
    <CollapsibleCouponSection {...views.history} store={store}/>
    <CollapsibleCouponSection {...views.offers} store={store}/>
    <CollapsibleCouponSection {...views.upcoming} store={store}/>
  </s-stack>;

  const selected=views[view]??views.ready;
  return (
    <s-stack direction="block" gap="small-200">
      <s-section>
        <s-heading>My Coupons</s-heading>
        <s-select label="Coupons and offers" value={view}
          onChange={event=>setView(event.currentTarget.value)}>
          {Object.entries(views).map(([key,{title}])=>(
            <s-option key={key} value={key}>{title}</s-option>
          ))}
        </s-select>
      </s-section>
      {storeError && (view==='ready'||view==='offers') && <s-banner tone="critical">
        Shopify storefront identity is unavailable. Coupon links are disabled.
      </s-banner>}
      <CouponFeed {...selected} store={store}/>
      <s-button variant="secondary" onClick={()=>onNavigate('rewards')}>View Rewards</s-button>
    </s-stack>
  );
}

function CollapsibleCouponSection(props) {
  const [open,setOpen]=useState(false);
  return <s-section>
   <s-stack direction="block" gap="small-200">
    <s-clickable inlineSize="100%" padding="small-100 base" borderRadius="base" background="subdued"
      accessibilityLabel={(open?'Hide ':'Show ')+props.title}
      onClick={()=>setOpen(previous=>!previous)}>
      <s-grid inlineSize="100%" gridTemplateColumns="minmax(0, 1fr) auto" gap="small-200" alignItems="center">
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-icon type={props.kind==='upcoming'?'calendar':props.kind==='public'?'discount':'receipt'} tone="custom"/>
          <s-text type="strong">{props.title}</s-text>
        </s-stack>
        <s-icon type={open?'chevron-up':'chevron-down'}/>
      </s-grid>
    </s-clickable>
    {open&&<CouponFeed {...props} inSection/>}
   </s-stack>
  </s-section>;
}
