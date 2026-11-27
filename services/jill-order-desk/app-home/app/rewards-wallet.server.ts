import {applyWorkRewardWallet} from "../../work-reward-wallet-transport.mjs";

type WalletEnv={JILL_WORK_HQ_REWARD_APPLY_ENABLED?:string;JILL_WORK_REWARD_WALLET_ENDPOINT?:string;
  JILL_WORK_REWARD_ADJUSTMENT_SECRET?:string};
type StoredReceipt={member_id:string;operation_id:string;revision:number;delta:number;actor_staff_id:string;reverses?:string|null};

export function workRewardsWallet(env:WalletEnv){
  return {
    enabled:env.JILL_WORK_HQ_REWARD_APPLY_ENABLED==="true",
    applyWallet:(receipt:StoredReceipt)=>applyWorkRewardWallet({
      approvedEndpoint:env.JILL_WORK_REWARD_WALLET_ENDPOINT,
      secret:env.JILL_WORK_REWARD_ADJUSTMENT_SECRET,receipt,
    }),
  };
}
