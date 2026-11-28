import {WORK_CUSTOM_ORDER_ACCOUNT_URL} from './customer-custom-orders.mjs';

const endpoint=new URL('/jill-reward-giveaways',WORK_CUSTOM_ORDER_ACCOUNT_URL).href;
export async function requestWorkRewardGiveaways({sessionToken,customerId,command,request=fetch}){
  const token=await sessionToken?.get();
  if(typeof token!=='string'||!token)throw Error('session_unavailable');
  const response=await request(endpoint,{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(command),
  });
  const model=await response.json();
  if(response.status===503&&model?.code==='not_connected')return null;
  if(!response.ok||model?.ok!==true||model.customer_id!==customerId)throw Error('giveaways_unavailable');
  return model;
}
