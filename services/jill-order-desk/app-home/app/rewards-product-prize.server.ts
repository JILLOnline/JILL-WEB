type Admin={graphql:(query:string,options:{variables:Record<string,unknown>})=>Promise<Response>};
type Line={quantity:number;currentQuantity:number;variant?:{id:string};discountedUnitPriceAfterAllDiscountsSet?:{shopMoney?:{amount:string}}};
type Order={id:string;cancelledAt:string|null;processedAt:string;displayFulfillmentStatus:string;customer?:{id:string};
  lineItems?:{nodes:Line[];pageInfo:{hasNextPage:boolean}}};
const query=`query WorkProductPrizeOrder($id: ID!) {
  order(id: $id) {
    id cancelledAt processedAt displayFulfillmentStatus customer { id }
    lineItems(first: 50) {
      nodes { quantity currentQuantity variant { id } discountedUnitPriceAfterAllDiscountsSet { shopMoney { amount } } }
      pageInfo { hasNextPage }
    }
  }
}`;

export async function verifyWorkRewardProductPrize(admin:Admin,{orderId,memberId,variantId,notBefore}:{
  orderId:string;memberId:string;variantId:string;notBefore:number;
}){
  const response=await admin.graphql(query,{variables:{id:orderId}});
  if(!response.ok)throw Error("shopify_order_unavailable");
  const result=await response.json() as {errors?:unknown[];data?:{order?:Order}};
  if(result.errors?.length)throw Error("shopify_order_unavailable");
  const order=result.data?.order;
  if(!order||!(Date.parse(order.processedAt)>=notBefore)||order.id!==orderId||order.customer?.id!==memberId||order.cancelledAt!==null||
    order.displayFulfillmentStatus!=="FULFILLED"||order.lineItems?.pageInfo.hasNextPage!==false||
    !Array.isArray(order.lineItems.nodes))return false;
  const lines=order.lineItems.nodes.filter(line=>line.variant?.id===variantId);
  const amount=lines[0]?.discountedUnitPriceAfterAllDiscountsSet?.shopMoney?.amount;
  return lines.length===1&&lines[0].quantity===1&&lines[0].currentQuantity===1&&typeof amount==="string"&&/^0(?:\.0+)?$/.test(amount);
}
