import {workRewardJournalEnabled} from "../../work-reward-adjustment-journal.mjs";
import {parsePublicPromotionSnapshot,parseUpcomingPromotions} from "../../../../shared/customer-coupons.mjs";

type Admin={graphql:(query:string,options:{variables:Record<string,unknown>})=>Promise<Response>};
type Offer={summary:string;details:string;endsAt:string|null};
type Upcoming={title:string;summary:string;startsAt:string;endsAt:string|null};
type Catalog={active:Offer[];upcoming:Upcoming[]|null;lastSync:string};
const query=`query WorkRewardsPublicOffers {
  shop { snapshot: metafield(namespace: "jill_promotions", key: "active_public_codes") { value } }
}`;

export async function readWorkRewardsOffers(admin:Admin,now=Date.now()):Promise<Catalog>{
  const source=await admin.graphql(query,{variables:{}});
  if(!source.ok)throw Error("offers_unavailable");
  const result=await source.json() as {errors?:unknown[];data?:{shop?:{snapshot?:{value:string}}}};
  const value=result.data?.shop?.snapshot?.value;
  if(result.errors?.length||!value)throw Error("offers_unavailable");
  const active=parsePublicPromotionSnapshot(value,now).map(({summary,details,endsAt}:Offer)=>({summary,details,endsAt}));
  let upcoming:Upcoming[]|null=null;
  try{upcoming=parseUpcomingPromotions(value,now);}catch{}
  return {active,upcoming,lastSync:JSON.parse(value).synced_at};
}

export function workRewardOffersEnabled(env:Parameters<typeof workRewardJournalEnabled>[0] &
  {JILL_WORK_HQ_REWARD_OFFERS_ENABLED?:string}){
  return workRewardJournalEnabled(env)&&env.JILL_WORK_HQ_REWARD_OFFERS_ENABLED==="true";
}

