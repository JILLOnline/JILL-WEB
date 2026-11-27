import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHmac} from 'node:crypto';
import {applyWorkRewardWallet} from '../services/jill-order-desk/work-reward-wallet-transport.mjs';

const source=readFileSync(new URL('../backend/google-apps-script/JILL_Custom_Order_Automation_REWARDS.gs',import.meta.url),'utf8');
const start=source.indexOf('function rewardMetafieldInput_(');
const end=source.indexOf('function rewardCode_(',start);
assert.ok(start>=0&&end>start);
const member='gid://shopify/Customer/123';
const customer={id:member,pointsEarned:{value:'30',compareDigest:'earned'},
  pointsBalance:{value:'20',compareDigest:'balance'},coupons:{value:'[]',compareDigest:'coupons'}};
let gate=false,locked=false,writes=0,loseAcknowledgment=false;
const key='fixture-signing-key'.repeat(3);
let configuredShop='jill-work.myshopify.com';
const context=vm.createContext({
  JILL_REWARDS_RUNTIME:'WORK',JILL_CUSTOM_ORDER_SANDBOX:false,
  PropertiesService:{getScriptProperties:()=>({getProperty:name=>({
    JILL_WORK_REWARD_ADJUSTMENTS_ENABLED:gate?'true':'false',
    JILL_WORK_REWARD_ADJUSTMENT_SECRET:key,SHOPIFY_SHOP:configuredShop,
  })[name]})},
  Utilities:{computeHmacSha256Signature:(message,secret)=>[...createHmac('sha256',secret).update(message).digest()]},
  clean_:value=>String(value??'').trim(), normalizeShopDomain_:value=>value,
  constantTimeEqual_:(a,b)=>a===b,json_:value=>value,
  LockService:{getScriptLock:()=>({waitLock(){assert.equal(locked,false);locked=true;},
    releaseLock(){assert.equal(locked,true);locked=false;}})},
  getRewardsCustomer_:()=>structuredClone(customer),
  rewardWallet_:()=>[],
  rewardCommittedPoints_:()=>10,
  setRewardMetafields_:fields=>{
    assert.equal(fields.length,2);
    const [history,balance]=fields;
    assert.equal(history.key,'manual_adjustments');
    assert.equal(balance.key,'points_balance');
    assert.equal(history.compareDigest,customer.manualAdjustments?.compareDigest??null);
    assert.equal(balance.compareDigest,customer.pointsBalance.compareDigest);
    customer.manualAdjustments={value:history.value,compareDigest:'history-'+(++writes)};
    customer.pointsBalance={value:balance.value,compareDigest:'balance-'+writes};
    if(loseAcknowledgment)throw Error('lost acknowledgment');
  },
});
vm.runInContext(source.slice(start,end),context);
const command=(revision,delta,number,extra={})=>({member_id:member,revision,delta,
  actor_staff_id:'123',operation_id:'jill:work:reward:12345678-aaaa-4bbb-8ccc-'+String(number).padStart(12,'0'),...extra});
const apply=receipt=>context.applyWorkRewardAdjustment_(receipt);
const grant=command(1,12,1);
assert.equal(apply(grant).code,'not_enabled');
gate=true;
loseAcknowledgment=true;
assert.throws(()=>apply(grant),/lost acknowledgment/);
loseAcknowledgment=false;
assert.equal(apply(grant).code,'already_applied');
assert.equal(apply(grant).balance,32);
assert.equal(writes,1);
assert.equal(apply({...grant,delta:13}).code,'operation_conflict');
assert.equal(apply(command(3,1,3)).code,'revision_conflict');
const deduction=command(2,-7,2);
assert.equal(apply(deduction).balance,25);
assert.equal(apply(command(3,-26,3)).code,'insufficient_points');
assert.equal(apply(command(3,7,4,{reverses:deduction.operation_id})).balance,32);
assert.equal(apply(command(4,7,5,{reverses:deduction.operation_id})).code,'invalid_reversal');
assert.equal(context.rewardAdjustedEarned_(customer,19),31);
assert.equal(customer.pointsEarned.value,'30');
assert.equal(customer.coupons.value,'[]');
assert.equal(locked,false);
assert.throws(()=>context.rewardAdjustedEarned_({pointsEarned:customer.pointsEarned,
  manualAdjustments:{value:'{}'}}),/Invalid Rewards adjustment history/);
const transport=command(4,9,10);
const config={approvedEndpoint:'https://script.google.com/macros/s/AKfycbFixture/exec',
  secret:key,receipt:transport};
const backend=(modifyRequest,modifyResponse)=>async(_url,{body})=>{
  const form=new URLSearchParams(body);
  if(modifyRequest)modifyRequest(form);
  const parameter=Object.fromEntries(form);
  const parameters=Object.fromEntries([...new Set(form.keys())].map(key=>[key,form.getAll(key)]));
  const result=context.jillWorkRewardAdjustmentRequest_({parameter,parameters,postData:{length:form.toString().length}});
  if(modifyResponse)modifyResponse(result);
  return Response.json(result);
};
const signed=(request,response)=>applyWorkRewardWallet({...config,backendFetch:backend(request,response)});
assert.equal((await signed(form=>form.set('delta','10'))).code,'unconfirmed');
assert.equal((await signed(form=>form.append('delta','9'))).code,'unconfirmed');
configuredShop='wrong-shop.myshopify.com';
assert.equal((await signed()).code,'unconfirmed');
configuredShop='jill-work.myshopify.com';
assert.equal(writes,3);
assert.equal((await signed(undefined,result=>{result.balance_after++;})).code,'unconfirmed');
const recovered=await signed();
assert.equal(recovered.code,'already_applied');
assert.equal(recovered.balance_after,41);
assert.equal(writes,4);
const reversal={...command(5,-9,11),reverses:transport.operation_id};
const reverse=modify=>applyWorkRewardWallet({...config,receipt:reversal,backendFetch:backend(modify)});
assert.equal((await reverse(form=>form.set('reverses',''))).code,'unconfirmed');
const compensated=await reverse();
assert.equal(compensated.code,'applied');
assert.equal(compensated.balance_after,32);
assert.equal((await reverse()).code,'already_applied');
assert.equal(writes,5);
assert.equal((await applyWorkRewardWallet({...config,approvedEndpoint:'https://example.com/api'})).code,'wallet_not_enabled');
console.log('PASS wallet adjustment source: atomic balance and history, lost ACK, deductions, reversals, and adjusted reconciliation inputs.');
