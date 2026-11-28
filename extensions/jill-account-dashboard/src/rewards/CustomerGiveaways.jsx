import {useEffect,useState} from 'preact/hooks';
import {requestWorkRewardGiveaways} from '../../../../shared/customer-reward-giveaways.mjs';

export default function CustomerGiveaways({customerId}){
  const [state,setState]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [refresh,setRefresh]=useState(0);
  const sessionToken=typeof shopify!=='undefined'?shopify.sessionToken:null;
  useEffect(()=>{
    let active=true;
    requestWorkRewardGiveaways({sessionToken,customerId,command:{action:'list'}}).then(model=>{
      if(active)setState({customerId,items:model?.giveaways??null});
    }).catch(()=>{if(active)setState(null);});
    return ()=>{active=false;};
  },[customerId,refresh]);
  if(state?.customerId!==customerId||!state?.items?.length)return null;
  const unclaimed=state.items.filter(item=>item.can_claim).length;
  const date=value=>new Date(value).toLocaleDateString();
  return <s-section>
    <s-stack direction="block" gap="base">
      <s-heading>Giveaways and entries</s-heading>
      {unclaimed>0&&<s-banner tone="success">{unclaimed===1?
        'You won a giveaway. Claim your prize below.':'You have '+unclaimed+' giveaway prizes to claim.'}</s-banner>}
      {error&&<s-banner tone="warning">{error}</s-banner>}
      {state.items.map(item=><s-box key={item.id} padding="base" border="base base solid">
        <s-stack direction="block" gap="small-100">
          <s-heading>{item.name}</s-heading>
          <s-text>{item.prize}</s-text>
          <s-text>Entries close {date(item.closes_at)}</s-text>
          {item.entered_at&&<s-text>Entered {date(item.entered_at)}</s-text>}
          {item.drawn_at&&<s-badge tone="success">{item.points_reversed_at?'Points reversed':item.points_applied_at?'Points added to wallet':
            item.points_queued_at?'Points pending':item.fulfilled_at?'Prize fulfilled':'Winner'}</s-badge>}
          {item.claimed_at&&<s-text>Prize claim received {date(item.claimed_at)}</s-text>}
          {item.can_claim&&<s-button disabled={busy} onClick={async()=>{
            setBusy(true);
            setError('');
            try{
              const result=await requestWorkRewardGiveaways({sessionToken,customerId,command:{action:'claim',id:item.id}});
              if(result?.code!=='claimed')throw Error('claim_unconfirmed');
              setState(previous=>previous?.customerId!==customerId?previous:{...previous,items:previous.items.map(row=>
                row.id===item.id?{...row,claimed_at:result.claimed_at,can_claim:false}:row)});
            }catch{setError('Prize claim could not be confirmed. Try again.');}
            finally{setBusy(false);setRefresh(value=>value+1);}
          }}>Claim prize</s-button>}
          {item.can_enter&&<s-button disabled={busy} onClick={async()=>{
            setBusy(true);
            setError('');
            try{
              const result=await requestWorkRewardGiveaways({sessionToken,customerId,command:{action:'enter',id:item.id}});
              if(result?.code!=='entered')throw Error('entry_unconfirmed');
              setState(previous=>previous?.customerId!==customerId?previous:{...previous,items:previous.items.map(row=>
                row.id===item.id?{...row,entered_at:result.entered_at,can_enter:false}:row)});
            }catch{setError('Entry could not be confirmed. Try again.');}
            finally{setBusy(false);setRefresh(value=>value+1);}
          }}>Enter giveaway</s-button>}
        </s-stack>
      </s-box>)}
    </s-stack>
  </s-section>;
}
