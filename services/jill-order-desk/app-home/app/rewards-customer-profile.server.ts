import {parseWorkShopifyPointsBalance} from "../../work-reward-adjustment-journal.mjs";
import {parsePersonalWallet} from "../../../../shared/customer-coupons.mjs";

type Admin={graphql:(query:string,options:{variables:Record<string,unknown>})=>Promise<Response>};
type Coupon={code:string;status:string;points:number;expiresAt:string};
type Order={id:string;name:string;processedAt:string;displayFinancialStatus:string|null;
  currentTotalPriceSet:{shopMoney:{amount:string;currencyCode:string}}};

async function readCustomer<T extends {id:string}>(admin:Admin,member:string,query:string):Promise<T>{
  const response=await admin.graphql(query,{variables:{id:member}});
  if(!response.ok)throw Error("customer_profile_unavailable");
  const payload=await response.json() as {errors?:unknown[];data?:{customer?:T}};
  if(payload.errors?.length||payload.data?.customer?.id!==member)throw Error("customer_profile_unverified");
  return payload.data.customer;
}

export async function readWorkRewardsCustomerProfile(admin:Admin,member:string){
  const [identity,purchases]=await Promise.allSettled([
    readCustomer<{id:string;tags:string[];coupons?:{value:string};lifetimeEarned?:{type:string;value:string}}>(admin,member,`
      query WorkRewardsCustomerProfile($id: ID!) {
        customer(id: $id) {
          id tags coupons: metafield(namespace: "jill_rewards", key: "coupons") { value }
          lifetimeEarned: metafield(namespace: "jill_rewards", key: "points_earned_lifetime") { type value }
        }
      }
    `),
    readCustomer<{id:string;orders?:{nodes:Order[];pageInfo:{hasNextPage:boolean}}}>(admin,member,`
      query WorkRewardsCustomerOrders($id: ID!) {
        customer(id: $id) {
          id orders(first: 10, sortKey: PROCESSED_AT, reverse: true) {
            nodes { id name processedAt displayFinancialStatus currentTotalPriceSet { shopMoney { amount currencyCode } } }
            pageInfo { hasNextPage }
          }
        }
      }
    `),
  ]);
  const data=identity.status==="fulfilled"?identity.value:null;
  const orders=purchases.status==="fulfilled"?purchases.value.orders:null;
  let coupons:Coupon[]|null=null;
  if(data?.coupons){
    try{coupons=parsePersonalWallet(data.coupons);}catch{coupons=null;}
  }
  return {
    tags:Array.isArray(data?.tags)?data.tags.filter(tag=>typeof tag==="string"):null,
    coupons,
    lifetimeEarned:parseWorkShopifyPointsBalance(data?.lifetimeEarned),
    orders:Array.isArray(orders?.nodes)?orders.nodes:null,
    moreOrders:orders?.pageInfo?.hasNextPage===true,
  };
}
