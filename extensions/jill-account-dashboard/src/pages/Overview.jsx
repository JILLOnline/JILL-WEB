import {useState} from 'preact/hooks';
import Rewards from './Rewards.jsx';
import Coupons from './Coupons.jsx';

export default function Overview() {
  const [walletRevision,setWalletRevision]=useState(0);
  return <Coupons walletRevision={walletRevision}
    walletSummary={<Rewards onWalletUpdate={()=>setWalletRevision(previous=>previous+1)}/>}/>;
}
