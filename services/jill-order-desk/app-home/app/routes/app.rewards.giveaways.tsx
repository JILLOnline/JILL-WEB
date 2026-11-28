import {verifyWorkRewardProductPrize} from "../rewards-product-prize.server";
import {useEffect,useRef,useState} from "react";
import {Form,Link,useFetcher,useLoaderData,type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {loadDirectory} from "../rewards-directory.server";
import {readBoundedCommand} from "../rewards-command.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {listWorkRewardGiveaways,readWorkRewardGiveawayEntries,runWorkRewardGiveaway,workRewardGiveawaysEnabled,workRewardGiveawayAutomaticDrawEnabled,workRewardGiveawayPointAwardsEnabled,workRewardGiveawayProductReceiptsEnabled}
  from "../../../work-reward-giveaways.mjs";
import "../visuals/styles/screens/hq-request-management.css";

type Winner={product_order_id?:string|null;claimed_at?:number|null;applied_at?:string|null;operation_id?:string|null;member_id:string;drawn_at:number;fulfilled_at:number|null};
type Giveaway={id:string;name:string;prize:string;opens_at:number;closes_at:number;entries:number;
  required_tag:string;winner_count:number;prize_kind:string;prize_reference:string;winners:Winner[];automatic_draw:"enabled"|"disabled"|null};
type Page={code:string;productReceiptsEnabled?:boolean;pointAwardsEnabled?:boolean;entries?:{member_id:string;entered_at:number;claimed_at?:number|null;drawn_at:number|null;fulfilled_at:number|null}[];entryNext?:string|null;entriesUnavailable?:boolean;automaticDrawEnabled?:boolean;canPublish?:boolean;giveaways?:Giveaway[];selected?:Giveaway;now?:number;directory?:Awaited<ReturnType<typeof loadDirectory>>};
type Command={id:string;action:"create";name:string;prize:string;opens_at:number;closes_at:number;
  required_tag:string;winner_count:number;prize_kind:string;prize_reference:string}|
  {id:string;action:"verify_product_order";member:string;order_id:string}|
  {id:string;action:"enter"|"fulfill"|"queue_points";member:string}|{id:string;action:"draw"|"publish"|"enable_auto_draw"|"disable_auto_draw"};
const publicationEnabled=(env:{JILL_WORK_REWARD_GIVEAWAY_PUBLICATION_ENABLED?:string})=>
  env.JILL_WORK_REWARD_GIVEAWAY_PUBLICATION_ENABLED==="true";
const endpoint="/app/rewards/giveaways";
const json=(model:object)=>Response.json(model,{headers:{"cache-control":"private, no-store"}});
function authenticate({request,context}:LoaderFunctionArgs|ActionFunctionArgs){
  return authenticateWorkAdminOnce<{session:unknown;admin:Parameters<typeof loadDirectory>[0]}>({
    scope:context.cloudflare,authenticate:()=>workShopify(context.cloudflare.env).authenticate.admin(request),
  });
}

export async function loader(args:LoaderFunctionArgs){
  const env=args.context.cloudflare.env;
  if(!workRewardGiveawaysEnabled(env))return json({code:"not_enabled"});
  const {session,admin}=await authenticate(args);
  const automaticDrawEnabled=workRewardGiveawayAutomaticDrawEnabled(env);
  const pointAwardsEnabled=workRewardGiveawayPointAwardsEnabled(env);
  const productReceiptsEnabled=workRewardGiveawayProductReceiptsEnabled(env);
  const model=await listWorkRewardGiveaways({db:env.JILL_ORDER_DESK_WORK_DB,session,automaticDrawEnabled,pointAwardsEnabled,productReceiptsEnabled});
  if(model.code!=="ready")return json(model);
  const params=new URL(args.request.url).searchParams;
  const selected=(model.giveaways as Giveaway[]).find(item=>item.id===params.get("giveaway"));
  const now=Date.now();
  const directory=selected&&selected.opens_at<=now&&selected.closes_at>now?await loadDirectory(admin,params).catch(()=>undefined):undefined;
  const participants=selected?await readWorkRewardGiveawayEntries({db:env.JILL_ORDER_DESK_WORK_DB,session,
    giveawayId:selected.id,before:params.get("entry_before"),
    claimsEnabled:(env as {JILL_WORK_REWARD_GIVEAWAY_CLAIMS_ENABLED?:string}).JILL_WORK_REWARD_GIVEAWAY_CLAIMS_ENABLED==="true"}):null;
  return json({...model,selected,now,directory,automaticDrawEnabled,pointAwardsEnabled,productReceiptsEnabled,entries:participants?.entries,
    entryNext:participants?.next,entriesUnavailable:selected&&participants?.code!=="ready",canPublish:publicationEnabled(env as Parameters<typeof publicationEnabled>[0])});
}

export async function action(args:ActionFunctionArgs){
  const {request,context}=args;
  const env=context.cloudflare.env;
  if(!workRewardGiveawaysEnabled(env)||request.method!=="POST"||
    request.headers.get("origin")!==new URL(request.url).origin)return json({code:"access_denied"});
  const {session,admin}=await authenticate(args);
  let input;
  try{input=await readBoundedCommand(request);}catch{return json({code:"invalid_giveaway"});}
  return json(await runWorkRewardGiveaway({db:env.JILL_ORDER_DESK_WORK_DB,session,input,
    automaticDrawEnabled:workRewardGiveawayAutomaticDrawEnabled(env),
    pointAwardsEnabled:workRewardGiveawayPointAwardsEnabled(env),
    productReceiptsEnabled:workRewardGiveawayProductReceiptsEnabled(env),
    verifyProductOrder:(target:Parameters<typeof verifyWorkRewardProductPrize>[1])=>verifyWorkRewardProductPrize(admin,target),
    publicationEnabled:publicationEnabled(env as Parameters<typeof publicationEnabled>[0]),
    verifyMember:async (id:string)=>{
      const response=await admin.graphql("query WorkGiveawayEntrant($id: ID!) { customer(id: $id) { id tags } }",{variables:{id}});
      if(!response.ok)return false;
      const result=await response.json() as {errors?:unknown[];data?:{customer?:{id:string;tags:string[]}}};
      return !result.errors?.length&&result.data?.customer?.id===id?result.data.customer.tags:false;
    },
  }));
}

const messages:Record<string,string>={
  published:"Published to My JILL.",publication_unavailable:"Customer entry requires an open-eligibility giveaway with a future closing time.",
  automatic_draw_enabled:"Automatic drawing is scheduled.",
  automatic_draw_disabled:"Automatic drawing is canceled.",
  automatic_draw_unavailable:"Publish the giveaway and enable automatic drawing before entries close.",
  points_queued:"Points prize queued in the wallet journal.",claim_required:"The winner must claim the prize in My JILL first.",
  product_fulfilled:"Shopify product prize fulfillment verified.",
  order_unverified:"Shopify did not verify this order as a fulfilled, zero-price prize for the winner.",
  invalid_order:"Enter a valid Shopify order ID.",
  created:"Giveaway created.",entered:"Entry confirmed.",drawn:"Winner confirmed.",
  fulfilled:"Prize fulfillment recorded.",no_entries:"There are no eligible entries.",
  invalid_giveaway:"Check the giveaway name, prize, and closing time.",
  ineligible:"This customer does not meet the giveaway eligibility rule.",entry_not_open:"This giveaway has not opened.",
  prize_execution_disabled:"Prize execution is disabled.",
  entry_closed:"Entries have closed.",still_open:"The drawing opens after entry closes.",
  member_unverified:"Shopify could not verify this customer.",
  unconfirmed:"The operation could not be confirmed. Retry the original submission.",
};
export default function WorkRewardsGiveaways(){
  const data=useLoaderData<typeof loader>() as Page;
  const fetcher=useFetcher<{code:string}>();
  const [showCreate,setShowCreate]=useState(false);
  const [copy,setCopy]=useState<Giveaway|null>(null);
  const [prizeKind,setPrizeKind]=useState("manual");
  const [pending,setPending]=useState<Command|null>(null);
  const handled=useRef<typeof fetcher.data>(undefined);
  const busy=fetcher.state!=="idle";
  const locked=busy||pending!==null;
  useEffect(()=>{
    if(busy||!fetcher.data||handled.current===fetcher.data)return;
    handled.current=fetcher.data;
    if(fetcher.data.code!=="unconfirmed")setPending(null);
    if(fetcher.data.code==="created")setShowCreate(false);
  },[busy,fetcher.data]);
  const submit=(command:Command)=>{
    setPending(command);
    fetcher.submit(command,{method:"POST",action:endpoint,encType:"application/json"});
  };
  const selected=data.selected;
  return <s-page heading="Rewards giveaways" inlineSize="large"><s-section>
    <main className="jill-workspace__main">
      <Link to="/app/rewards">Rewards members</Link>
      {data.code!=="ready"?<p role="status">Giveaways are unavailable.</p>:<>
        {!showCreate&&<button type="button" disabled={locked} onClick={()=>{setCopy(null);setPrizeKind("manual");setShowCreate(true);}}>New giveaway</button>}
        {showCreate&&<form onSubmit={event=>{
          event.preventDefault();
          if(locked)return;
          const values=new FormData(event.currentTarget);
          submit({id:crypto.randomUUID(),action:"create",name:String(values.get("name")),
            prize:String(values.get("prize")),opens_at:Date.parse(String(values.get("open"))+"Z"),
            required_tag:String(values.get("tag")??""),winner_count:Number(values.get("winners")),
            prize_kind:prizeKind,prize_reference:String(values.get("reference")??""),closes_at:Date.parse(String(values.get("close"))+"Z")});
        }}>
          <fieldset className="jill-inbox__selection-bar" disabled={locked}>
            <legend>Create giveaway</legend>
            <label>Name <input name="name" required maxLength={100} defaultValue={copy?(copy.name+" copy").slice(0,100):""}/></label>
            <label>Prize description <input name="prize" required maxLength={240} defaultValue={copy?.prize}/></label>
            <label>Prize type <select value={prizeKind} onChange={event=>setPrizeKind(event.target.value)}>
              <option value="manual">Manual</option><option value="points">Points</option><option value="product">Shopify product</option>
            </select></label>
            {prizeKind!=="manual"&&<label>{prizeKind==="points"?"Prize points":"Shopify product variant ID"}
              <input key={prizeKind} name="reference" required maxLength={60}
                defaultValue={copy?.prize_kind===prizeKind?copy.prize_reference:""}/>
            </label>}
            <label>Required Shopify tag <input name="tag" maxLength={100} defaultValue={copy?.required_tag}/></label>
            <label>Number of winners <input name="winners" type="number" min={1} max={20} defaultValue={copy?.winner_count??1}/></label>
            <label>Entries open (UTC) <input name="open" type="datetime-local" required/></label>
            <label>Entries close (UTC) <input name="close" type="datetime-local" required/></label>
            <button type="submit">Create giveaway</button>
            <button type="button" onClick={()=>setShowCreate(false)}>Cancel</button>
          </fieldset>
        </form>}
        {fetcher.data&&<p role="status">{messages[fetcher.data.code]??"The giveaway operation was unavailable."}</p>}
        {pending&&!busy&&<button type="button" onClick={()=>submit(pending)}>Retry original submission</button>}
        {data.giveaways?.length?<ul>{data.giveaways.map(item=><li key={item.id}>
          <Link to={"?"+new URLSearchParams({giveaway:item.id})}>{item.name}</Link>
          {" · "}{item.entries} entries · {item.winners.length?item.winners.length+" drawn":
            item.opens_at>(data.now??0)?"Scheduled":item.closes_at>(data.now??0)?"Entries open":"Entries closed"}
        </li>)}</ul>:<p>No giveaways created.</p>}
        {selected&&<section aria-label="Giveaway details">
          <h2>{selected.name}</h2>
          <p>Prize {selected.prize}</p>
          {data.canPublish&&!selected.required_tag&&selected.closes_at>(data.now??0)&&
            <button type="button" disabled={locked} onClick={()=>{
              if(confirm("Publish this giveaway to signed-in My JILL customers?"))submit({id:selected.id,action:"publish"});
            }}>Publish to My JILL</button>}
          <button type="button" disabled={locked||showCreate} onClick={()=>{
            setCopy(selected);setPrizeKind(selected.prize_kind);setShowCreate(true);
          }}>Duplicate giveaway</button>
          <h3>Participation history</h3>
          {data.entriesUnavailable?<p>Participation history is unavailable.</p>:data.entries?.length?
            <ul>{data.entries.map(entry=><li key={entry.member_id}>
              <Link to={"/app/rewards?"+new URLSearchParams({member:entry.member_id,view:"profile"})}>
                Customer {entry.member_id.split("/").at(-1)}
              </Link>{" · "}<time dateTime={new Date(entry.entered_at).toISOString()}>
                {new Date(entry.entered_at).toLocaleString()}
              </time>{" · "}{entry.fulfilled_at?"Fulfilled":entry.claimed_at?"Claim received":entry.drawn_at?"Winner":"Entered"}
            </li>)}</ul>:<p>No entries recorded.</p>}
          {data.entryNext&&<Link to={"?"+new URLSearchParams({giveaway:selected.id,
            entry_before:data.entryNext,q:data.directory?.query??""})}>More entries</Link>}
          {data.automaticDrawEnabled&&selected.winners.length===0&&
            (selected.automatic_draw==="disabled"?<p>Automatic drawing canceled.</p>:
              <button type="button" disabled={locked||(!selected.automatic_draw&&selected.closes_at<=(data.now??0))}
                onClick={()=>submit({id:selected.id,action:selected.automatic_draw?"disable_auto_draw":"enable_auto_draw"})}>
                {selected.automatic_draw?"Cancel automatic drawing":"Schedule automatic drawing"}
              </button>)}
          {selected.winners.length?<ul>{selected.winners.map(winner=><li key={winner.member_id}>
            <Link to={"/app/rewards?"+new URLSearchParams({member:winner.member_id,view:"profile"})}>Open winner profile</Link>
            {" · "}{winner.product_order_id?"Shopify fulfillment verified":winner.applied_at?"Points applied":winner.operation_id?"Points queued":
              winner.fulfilled_at?"Fulfilled":selected.prize_kind==="manual"?"Pending fulfillment":
              selected.prize_kind==="points"&&data.pointAwardsEnabled?
                winner.claimed_at?"Ready to queue":"Awaiting winner claim":
                selected.prize_kind==="product"&&data.productReceiptsEnabled?"Awaiting Shopify verification":"Prize execution disabled"}
            {selected.prize_kind==="points"&&data.pointAwardsEnabled&&winner.claimed_at&&!winner.operation_id&&
              <button type="button" disabled={locked} onClick={()=>{
                if(confirm("Queue "+selected.prize_reference+" points for this winner?"))
                  submit({id:selected.id,action:"queue_points",member:winner.member_id});
              }}>Queue points prize</button>}
            {selected.prize_kind==="product"&&data.productReceiptsEnabled&&!winner.product_order_id&&
              <form onSubmit={event=>{
                event.preventDefault();
                if(locked)return;
                const id=String(new FormData(event.currentTarget).get("order")??"").trim();
                const order_id=/^[1-9][0-9]{0,19}$/.test(id)?"gid://shopify/Order/"+id:id;
                submit({id:selected.id,action:"verify_product_order",member:winner.member_id,order_id});
              }}>
                <label>Shopify order ID <input name="order" required maxLength={60} disabled={locked}/></label>
                <button type="submit" disabled={locked}>Verify Shopify fulfillment</button>
              </form>}
            {!winner.fulfilled_at&&selected.prize_kind==="manual"&&<button type="button" disabled={locked} onClick={()=>{
              if(confirm("Confirm the prize has been delivered?"))submit({id:selected.id,action:"fulfill",member:winner.member_id});
            }}>Mark prize fulfilled</button>}
          </li>)}</ul>:selected.closes_at<=(data.now??0)?
            <button type="button" disabled={locked||!selected.entries} onClick={()=>{
              if(confirm("Draw winners from the recorded entries?"))submit({id:selected.id,action:"draw"});
            }}>Draw winners</button>:selected.opens_at>(data.now??0)?<p>Entries are scheduled.</p>:<>
            <Form method="get" action={endpoint} className="jill-inbox__selection-bar">
              <input type="hidden" name="giveaway" value={selected.id}/>
              <label>Search Shopify customers <input type="search" name="q" maxLength={120}
                key={data.directory?.query} defaultValue={data.directory?.query}/></label>
              <button type="submit" disabled={locked}>Search</button>
            </Form>
            {data.directory?<ul>{data.directory.members.map(member=><li key={member.id}>{member.displayName}{" "}
              <button type="button" disabled={locked} onClick={()=>submit({id:selected.id,action:"enter",member:member.id})}>
                Add entry
              </button>
            </li>)}</ul>:<p>Shopify customers are unavailable.</p>}
            {data.directory?.next&&<Link to={"?"+new URLSearchParams({giveaway:selected.id,
              q:data.directory.query,after:data.directory.next})}>Next page</Link>}
          </>}
        </section>}
      </>}
    </main>
  </s-section></s-page>;
}
