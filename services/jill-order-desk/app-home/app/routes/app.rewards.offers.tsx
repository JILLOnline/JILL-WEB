import {Form,Link,useLoaderData,type LoaderFunctionArgs} from "react-router";
import {readWorkRewardsOffers,workRewardOffersEnabled} from "../rewards-offers.server";
import {workShopify} from "../shopify.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {readWorkMerchantPermission} from "../../../merchant-access.mjs";
import "../visuals/styles/screens/hq-request-management.css";

type Admin=Parameters<typeof readWorkRewardsOffers>[0];
type Catalog=Awaited<ReturnType<typeof readWorkRewardsOffers>>;
type Model={code:string;catalog?:Catalog;search?:string;filter?:string};
const endpoint="/app/rewards/offers";
const json=(model:Model)=>Response.json(model,{headers:{"cache-control":"private, no-store"}});
const date=(value:string)=>new Date(value).toLocaleString();
export async function loader({request,context}:LoaderFunctionArgs){
  const env=context.cloudflare.env;
  if(!workRewardOffersEnabled(env))return json({code:"not_enabled"});
  const {session,admin}=await authenticateWorkAdminOnce<{session:unknown;admin:Admin}>({scope:context.cloudflare,
    authenticate:()=>workShopify(env).authenticate.admin(request)});
  const grant=await readWorkMerchantPermission({db:env.JILL_ORDER_DESK_WORK_DB,session,action:"rewards.journal.read"});
  if(!grant.allowed||!("role" in grant)||grant.role!=="owner")return json({code:"access_denied"});
  const params=new URL(request.url).searchParams;
  const search=(params.get("q")??"").trim().slice(0,100);
  const filter=params.get("status")??"all";
  if(!["all","active","upcoming"].includes(filter))return json({code:"invalid_filter"});
  try{
    const catalog=await readWorkRewardsOffers(admin);
    const needle=search.toLowerCase();
    return json({code:"ready",search,filter,catalog:{...catalog,
      active:catalog.active.filter(offer=>(offer.summary+" "+offer.details).toLowerCase().includes(needle)),
      upcoming:catalog.upcoming?.filter(offer=>(offer.title+" "+offer.summary).toLowerCase().includes(needle))??null,
    }});
  }catch{return json({code:"source_unavailable",search,filter});}
}

export default function WorkRewardsOffers(){
  const {catalog,search,filter,code}=useLoaderData<typeof loader>() as Model;
  const showActive=filter!=="upcoming";
  const showUpcoming=filter!=="active";
  return <s-page heading="Rewards offers" inlineSize="large"><s-section>
    <main className="jill-workspace__main">
      <Link to="/app/rewards">Rewards members</Link>
      {code==="ready"&&catalog?<>
        <p>Storewide Shopify offers shown in My JILL. Last synchronized <time dateTime={catalog.lastSync}>{date(catalog.lastSync)}</time>.</p>
        <Form method="get" action={endpoint} className="jill-inbox__selection-bar">
          <label>Search offers <input name="q" type="search" maxLength={100} key={search} defaultValue={search}/></label>
          <label>Status <select name="status" key={filter} defaultValue={filter}>
            <option value="all">All</option><option value="active">Active</option><option value="upcoming">Upcoming</option>
          </select></label>
          <button type="submit">Filter</button>
        </Form>
        {showActive&&<section aria-label="Active storewide offers">
          <h2>Active</h2>
          {catalog.active.length?<ul>{catalog.active.map((offer,i)=><li key={i}>
            <strong>{offer.summary}</strong>
            {offer.details&&offer.details!==offer.summary&&<p>{offer.details}</p>}
            {offer.endsAt&&<p>Ends <time dateTime={offer.endsAt}>{date(offer.endsAt)}</time></p>}
          </li>)}</ul>:<p>No active offers match.</p>}
        </section>}
        {showUpcoming&&<section aria-label="Upcoming storewide offers">
          <h2>Upcoming</h2>
          {catalog.upcoming===null?<p role="status">Upcoming offers are temporarily unavailable.</p>:
            catalog.upcoming.length?<ul>{catalog.upcoming.map((offer,i)=><li key={i}>
              <strong>{offer.title}</strong>
              {offer.title!==offer.summary&&<p>{offer.summary}</p>}
              <p>Starts <time dateTime={offer.startsAt}>{date(offer.startsAt)}</time></p>
            </li>)}</ul>:<p>No upcoming offers match.</p>}
        </section>}
      </>:<p role="status">The Shopify offers feed is unavailable.</p>}
    </main>
  </s-section></s-page>;
}
