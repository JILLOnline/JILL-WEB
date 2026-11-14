import {useEffect,useRef,useState} from 'preact/hooks';
import {loadAccountHubScopedSummary} from '../../../../shared/customer-account-api.mjs';
import {reconcileMyJillAccountScope} from '../../../../shared/myjill-account-scope.mjs';

// Reuses the existing Shopify account reader/transition contract. This lease
// only fences ephemeral UI work; the backend still authenticates every request.
export function useAccountScope(enabled=false){
 const [account,setAccount]=useState({status:'loading',scope:null,summary:null});
 const generation=useRef(0),lease=useRef(null);
 useEffect(()=>{
  let active=true;
  const fail=()=>{
   lease.current?.abort();lease.current=null;generation.current++;
   if(active)setAccount(previous=>reconcileMyJillAccountScope(previous,{type:'failed'}));
  };
  const refresh=()=>{
   const epoch=++generation.current;
   lease.current?.abort();lease.current=null;
   setAccount(previous=>reconcileMyJillAccountScope(previous,{type:'checking'}));
   loadAccountHubScopedSummary().then(({principal,summary})=>{
    if(!active||epoch!==generation.current)return;
    const controller=new AbortController();lease.current=controller;
    const current=()=>{controller.signal.throwIfAborted();};
    const invalidate=()=>{if(active&&epoch===generation.current)fail();};
    const session={
     signal:controller.signal,
     sessionToken:{get:async()=>{
      current();let token;
      try{token=await shopify.sessionToken.get();}
      catch(error){invalidate();throw error;}
      current();
      if(!token){invalidate();throw Error('Contact session unavailable');}
      return token;
     }},
     request:async(url,options)=>{
      current();
      const response=await fetch(url,{...options,
       signal:AbortSignal.any([controller.signal,options.signal].filter(Boolean))});
      current();
      if(response?.status===401){invalidate();throw Error('Contact account verification expired');}
      return response;
     },
    };
    setAccount(previous=>({...reconcileMyJillAccountScope(previous,
     {type:'verified',principal,summary}),session}));
   }).catch(()=>{if(active&&epoch===generation.current)fail();});
  };
  if(enabled===true)refresh();else fail();
  const nav=typeof navigation!=='undefined'?navigation:null;
  const visible=()=>{if(document.visibilityState==='visible')refresh();};
  if(enabled===true){
   nav?.addEventListener?.('currententrychange',refresh);
   if(typeof document!=='undefined')document.addEventListener('visibilitychange',visible);
  }
  return ()=>{
   active=false;generation.current++;lease.current?.abort();lease.current=null;
   nav?.removeEventListener?.('currententrychange',refresh);
   if(typeof document!=='undefined')document.removeEventListener('visibilitychange',visible);
  };
 },[enabled]);
 return account;
}
