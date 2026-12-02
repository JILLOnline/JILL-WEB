import {useEffect,useRef,useState} from 'preact/hooks';
import {loadAccountHubScopedSummary}
 from '../../../../shared/customer-account-api.mjs';
import AccountHub from './AccountHub.jsx';
import {reconcileMyJillAccountScope}
 from '../../../../shared/myjill-account-scope.mjs';

// A verified Shopify Customer Account GID only partitions ephemeral hub
// state. It is NEVER displayed, used as endpoint ownership or persisted.
// The signed Custom Order/Contact readers remain independent authorities.
export default function ConnectedHub({workContactPreview=false}={}){
  const [accountState,setAccountState]=useState({
    status:'loading',summary:null,scope:null,
  });
  const currentRead=useRef(0);
  // Customer-initiated retry only rechecks the signed Shopify principal.
  // It never restores the previous customer's in-memory drafts by itself.
  const [retryNonce,setRetryNonce]=useState(0);
  const retryVerification=()=>setRetryNonce(n=>n+1);
  useEffect(()=>{
    let active=true;
    const refreshAccount=()=>{
      const generation=++currentRead.current;
      // Hide account-owned screens while a new Shopify principal is checked.
      // Preserve drafts only provisionally; the verified scope decides
      // whether the existing AccountHub may survive the next response.
      setAccountState(previous=>reconcileMyJillAccountScope(previous,
        {type:'checking'}));
      loadAccountHubScopedSummary()
        .then(({principal,summary})=>{
          if(!active||generation!==currentRead.current)return;
          setAccountState(previous=>reconcileMyJillAccountScope(previous,
            {type:'verified',principal,summary}));
        })
        .catch(()=>{
          if(!active||generation!==currentRead.current)return;
          // A missing/changed session invalidates all in-memory drafts:
          // "unverified" AccountHub gets a fresh key, never an old owner.
          setAccountState(previous=>reconcileMyJillAccountScope(previous,
            {type:'failed'}));
        });
    };
    refreshAccount();
    const nav=typeof navigation!=='undefined'?navigation:null;
    nav?.addEventListener?.('currententrychange',refreshAccount);
    const onVisibility=()=>{
      if(typeof document!=='undefined'&&document.visibilityState==='visible')
        refreshAccount();
    };
    if(typeof document!=='undefined')
      document.addEventListener('visibilitychange',onVisibility);
    return ()=>{
      active=false;
      currentRead.current++;
      nav?.removeEventListener?.('currententrychange',refreshAccount);
      if(typeof document!=='undefined')
        document.removeEventListener('visibilitychange',onVisibility);
    };
  },[retryNonce]);
  return <AccountHub key={accountState.scope??'unverified'}
    accountState={accountState} onRetryVerification={retryVerification}
    workContactPreview={workContactPreview}/>;
}
