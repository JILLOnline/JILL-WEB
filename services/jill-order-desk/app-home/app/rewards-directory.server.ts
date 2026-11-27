import {parseWorkShopifyPointsBalance} from "../../work-reward-adjustment-journal.mjs";

type Directory={members:{id:string;displayName:string;balance:number|null}[];next:string|null;query:string;cursor:string|null};
type Admin={graphql:(query:string,options:{variables:Record<string,unknown>})=>Promise<Response>};
const memberPattern=/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/;

export async function loadDirectory(admin:Admin,params:URLSearchParams):Promise<Directory>{
  const query=(params.get("q")??"").trim();
  const cursor=params.get("after");
  if(query.length>120||!/^[\p{L}\p{M}\p{N} @._'+-]*$/u.test(query)||cursor&&cursor.length>1024)
    throw Error("invalid_search");
  const search=query?query.split(/\s+/).map(term=>'"'+term+'"').join(" AND "):null;
  const response=await admin.graphql(
    `query WorkRewardDirectory($query: String, $after: String) {
      customers(first: 25, after: $after, query: $query) {
        nodes { id displayName pointsBalance: metafield(namespace: "jill_rewards", key: "points_balance") { type value } }
        pageInfo { hasNextPage endCursor }
      }
    }`,{variables:{query:search,after:cursor}},
  );
  if(!response.ok)throw Error("member_source_unavailable");
  const payload=await response.json() as {errors?:unknown[];data?:{customers?:{
    nodes:{id:string;displayName:string;pointsBalance?:{type:string;value:string}}[];
    pageInfo:{hasNextPage:boolean;endCursor:string|null};
  }}};
  const page=payload.data?.customers;
  if(payload.errors?.length||!Array.isArray(page?.nodes)||!page.pageInfo)
    throw Error("member_response_unverified");
  const members=page.nodes.filter(node=>memberPattern.test(node.id)).map(node=>({
    id:node.id,displayName:node.displayName,balance:parseWorkShopifyPointsBalance(node.pointsBalance),
  }));
  return {members,next:page.pageInfo.hasNextPage?page.pageInfo.endCursor:null,query,cursor};
}
