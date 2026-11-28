import {useEffect,useRef,useState} from "react";
import {Form,Link,useFetcher,useLoaderData,type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {loadDirectory} from "../rewards-directory.server";
import {readBoundedCommand} from "../rewards-command.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {listWorkRewardGiveaways,runWorkRewardGiveaway,workRewardGiveawaysEnabled}
  from "../../../work-reward-giveaways.mjs";
import "../visuals/styles/screens/hq-request-management.css";

type Giveaway={id:string;name:string;prize:string;closes_at:number;entries:number;winner:string|null;fulfilled_at:number|null};
type Page={code:string;giveaways?:Giveaway[];selected?:Giveaway;now?:number;directory?:Awaited<ReturnType<typeof loadDirectory>>};
type Command={id:string;action:"create";name:string;prize:string;closes_at:number}|
  {id:string;action:"enter";member:string}|{id:string;action:"draw"|"fulfill"};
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
  const model=await listWorkRewardGiveaways({db:env.JILL_ORDER_DESK_WORK_DB,session});
  if(model.code!=="ready")return json(model);
  const params=new URL(args.request.url).searchParams;
  const selected=(model.giveaways as Giveaway[]).find(item=>item.id===params.get("giveaway"));
  const now=Date.now();
  const directory=selected&&selected.closes_at>now?await loadDirectory(admin,params).catch(()=>undefined):undefined;
  return json({...model,selected,now,directory});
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
    verifyMember:async (id:string)=>{
      const response=await admin.graphql("query WorkGiveawayEntrant($id: ID!) { customer(id: $id) { id } }",{variables:{id}});
      if(!response.ok)return false;
      const result=await response.json() as {errors?:unknown[];data?:{customer?:{id:string}}};
      return !result.errors?.length&&result.data?.customer?.id===id;
    },
  }));
}

const messages:Record<string,string>={
  created:"Giveaway created.",entered:"Entry confirmed.",drawn:"Winner confirmed.",
  fulfilled:"Prize fulfillment recorded.",no_entries:"There are no eligible entries.",
  invalid_giveaway:"Check the giveaway name, prize, and closing time.",
  entry_closed:"Entries have closed.",still_open:"The drawing opens after entry closes.",
  member_unverified:"Shopify could not verify this customer.",
  unconfirmed:"The operation could not be confirmed. Retry the original submission.",
};
export default function WorkRewardsGiveaways(){
  const data=useLoaderData<typeof loader>() as Page;
  const fetcher=useFetcher<{code:string}>();
  const [showCreate,setShowCreate]=useState(false);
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
        {!showCreate&&<button type="button" disabled={locked} onClick={()=>setShowCreate(true)}>New giveaway</button>}
        {showCreate&&<form onSubmit={event=>{
          event.preventDefault();
          if(locked)return;
          const values=new FormData(event.currentTarget);
          submit({id:crypto.randomUUID(),action:"create",name:String(values.get("name")),
            prize:String(values.get("prize")),closes_at:Date.parse(String(values.get("close"))+"Z")});
        }}>
          <fieldset className="jill-inbox__selection-bar" disabled={locked}>
            <legend>Create giveaway</legend>
            <label>Name <input name="name" required maxLength={100}/></label>
            <label>Prize <input name="prize" required maxLength={240}/></label>
            <label>Entries close (UTC) <input name="close" type="datetime-local" required/></label>
            <button type="submit">Create giveaway</button>
            <button type="button" onClick={()=>setShowCreate(false)}>Cancel</button>
          </fieldset>
        </form>}
        {fetcher.data&&<p role="status">{messages[fetcher.data.code]??"The giveaway operation was unavailable."}</p>}
        {pending&&!busy&&<button type="button" onClick={()=>submit(pending)}>Retry original submission</button>}
        {data.giveaways?.length?<ul>{data.giveaways.map(item=><li key={item.id}>
          <Link to={"?"+new URLSearchParams({giveaway:item.id})}>{item.name}</Link>
          {" · "}{item.entries} entries · {item.fulfilled_at?"Fulfilled":item.winner?"Winner selected":
            item.closes_at>(data.now??0)?"Entries open":"Entries closed"}
        </li>)}</ul>:<p>No giveaways created.</p>}
        {selected&&<section aria-label="Giveaway details">
          <h2>{selected.name}</h2>
          <p>Prize {selected.prize}</p>
          {selected.winner?<><p><Link to={"/app/rewards?"+new URLSearchParams({member:selected.winner,view:"profile"})}>
            Open winner profile
          </Link></p>
          {!selected.fulfilled_at&&<button type="button" disabled={locked} onClick={()=>{
            if(confirm("Confirm the prize has been delivered?"))submit({id:selected.id,action:"fulfill"});
          }}>Mark prize fulfilled</button>}</>:selected.closes_at<=(data.now??0)?
            <button type="button" disabled={locked||!selected.entries} onClick={()=>{
              if(confirm("Draw one winner from the recorded entries?"))submit({id:selected.id,action:"draw"});
            }}>Draw winner</button>:<>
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
