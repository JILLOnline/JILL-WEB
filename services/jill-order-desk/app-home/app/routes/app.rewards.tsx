import {useEffect,useRef,useState} from "react";
import {Form,Link,useFetcher,useLoaderData,type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {readWorkMerchantPermission} from "../../../merchant-access.mjs";
import {WORK_REWARD_MEMBER_LIMIT,executeWorkRewardAdjustment,parseWorkShopifyPointsBalance,previewWorkRewardMembers,readWorkRewardActivity,readWorkRewardAdjustmentHistory,
  recordWorkRewardAdjustment,runWorkRewardAdjustmentBatch,workRewardJournalEnabled}
  from "../../../work-reward-adjustment-journal.mjs";
import {applyWorkRewardWallet} from "../../../work-reward-wallet-transport.mjs";
import {WorkRewardsBulk} from "../components/WorkRewardsBulk";
import "../visuals/styles/screens/hq-request-management.css";

type WorkAdmin={session:unknown;admin:{graphql:(query:string,options:{variables:Record<string,unknown>})=>Promise<Response>}};
type Entry={member_id?:string;operation_id:string;revision:number;delta:number;reason:string;created_at_ms:number;
  balance_after?:number|null;applied_at?:string|null;reverses?:string|null;has_reversal?:number};
type Command={member_id:string;operation_id:string;expected_revision:number;delta:number;reason:string;reverses?:string};
type Result={code:string;receipt?:Entry};
type DirectoryMember={id:string;displayName:string;balance:number|null};
type Directory={members:DirectoryMember[];next:string|null;query:string;cursor:string|null};
type Page={code:string;view?:string;filter?:string;truncated?:boolean;directory?:Directory;member?:string;title?:string;entries?:Entry[];next_before?:number|null;editing?:boolean;
  applying?:boolean;latest_revision?:number;can_write?:boolean;current_balance?:number|null};
type WalletEnv={JILL_WORK_HQ_REWARD_APPLY_ENABLED?:string;JILL_WORK_REWARD_WALLET_ENDPOINT?:string;
  JILL_WORK_REWARD_ADJUSTMENT_SECRET?:string};
type StoredReceipt={member_id:string;operation_id:string;revision:number;delta:number;actor_staff_id:string;reverses?:string|null};

const headers={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const json=<T extends {code:string}>(data:T)=>Response.json(data,{headers});
const memberPattern=/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/;
async function loadShopifyMembers(admin:WorkAdmin["admin"],ids:string[]){
  const response=await admin.graphql(
    "query WorkRewardMembers($ids: [ID!]!) { nodes(ids: $ids) { ... on Customer { id displayName pointsBalance: metafield(namespace: \"jill_rewards\", key: \"points_balance\") { type value } } } }",
    {variables:{ids}},
  );
  if(!response.ok)throw Error("member_source_unavailable");
  const payload=await response.json() as {errors?:unknown[];data?:{nodes?:Array<{
    id?:string;displayName?:string;pointsBalance?:{type:string;value:string};
  }|null>}};
  if(payload.errors?.length||!Array.isArray(payload.data?.nodes)||payload.data.nodes.length!==ids.length)
    throw Error("member_response_unverified");
  return new Map(payload.data.nodes.flatMap((node,i)=>{
    const id=ids[i];
    return node?.id===id?[[id,{title:typeof node.displayName==="string"?node.displayName:id,
      balance:parseWorkShopifyPointsBalance(node.pointsBalance)}] as const]:[];
  }));
}
async function loadDirectory(admin:WorkAdmin["admin"],params:URLSearchParams):Promise<Directory>{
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
export async function loader({request,context}:LoaderFunctionArgs){
  const env=context.cloudflare.env;
  if(!workRewardJournalEnabled(env))return json({code:"not_enabled"});
  const {session,admin}=await authenticateWorkAdminOnce<WorkAdmin>({scope:context.cloudflare,
    authenticate:()=>workShopify(env).authenticate.admin(request)});
  const db=env.JILL_ORDER_DESK_WORK_DB;
  const grant=await readWorkMerchantPermission({db,session,action:"rewards.journal.read"});
  if(grant.allowed!==true||!("role" in grant)||grant.role!=="owner")return json({code:"access_denied"});
  const params=new URL(request.url).searchParams;
  const write=await readWorkMerchantPermission({db,session,action:"rewards.journal.write"});
  const can_write=write.allowed===true&&"role" in write&&write.role==="owner";
  const applying=(env as typeof env & WalletEnv).JILL_WORK_HQ_REWARD_APPLY_ENABLED==="true"&&can_write;
  if(params.get("view")==="activity"){
    const filter=params.get("status")??"all";
    const activity=await readWorkRewardActivity({db,session,enabled:true,filter});
    return json({...activity,view:"activity",filter});
  }
  const id=params.get("member");
  if(!id){
    try{return json({code:"lookup",can_write,applying,directory:await loadDirectory(admin,params)});}
    catch(error){return json({code:error instanceof Error&&error.message==="invalid_search"?
      "invalid_search":"source_unavailable"});}
  }
  const member=/^[1-9][0-9]{0,19}$/.test(id)?"gid://shopify/Customer/"+id:id;
  if(!memberPattern.test(member))return json({code:"invalid_member"});
  try{
    const verified=(await loadShopifyMembers(admin,[member])).get(member);
    if(!verified)return json({code:"member_unverified"});
    const before=params.has("before")?Number(params.get("before")):undefined;
    const history=await readWorkRewardAdjustmentHistory({db,session,enabled:true,memberId:member,before});
    if(history.code!=="ready")return json(history);
    return json({...history,member,title:verified.title,current_balance:verified.balance,
      can_write,editing:before===undefined&&can_write,applying});
  }catch{return json({code:"source_unavailable"});}
}

async function readBoundedCommand(request:Request){
  if(request.headers.get("content-type")?.split(";")[0]!=="application/json")throw Error("invalid");
  const reader=request.body?.getReader();
  if(!reader)throw Error("invalid");
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let size=0,text="";
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>8192){await reader.cancel();throw Error("invalid");}
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  }finally{reader.releaseLock();}
}
export async function action({request,context}:ActionFunctionArgs){
  const env=context.cloudflare.env;
  if(!workRewardJournalEnabled(env))return json({code:"not_enabled"});
  if(request.method!=="POST"||request.headers.get("origin")!==new URL(request.url).origin)
    return json({code:"access_denied"});
  const {session,admin}=await authenticateWorkAdminOnce<WorkAdmin>({scope:context.cloudflare,
    authenticate:()=>workShopify(env).authenticate.admin(request)});
  let input;
  try{input=await readBoundedCommand(request);}catch{return json({code:"invalid_adjustment"});}
  const db=env.JILL_ORDER_DESK_WORK_DB;
  const wallet=env as typeof env & WalletEnv;
  const walletEnabled=wallet.JILL_WORK_HQ_REWARD_APPLY_ENABLED==="true";
  const applyWallet=(receipt:StoredReceipt)=>applyWorkRewardWallet({
    approvedEndpoint:wallet.JILL_WORK_REWARD_WALLET_ENDPOINT,
    secret:wallet.JILL_WORK_REWARD_ADJUSTMENT_SECRET,receipt,
  });
  if(!input||typeof input!=="object"||Array.isArray(input))return json({code:"invalid_adjustment"});
  if(Object.hasOwn(input,"preview_member_ids")){
    if(Object.keys(input).length!==1)return json({code:"invalid_members"});
    return json(await previewWorkRewardMembers({db,session,enabled:true,memberIds:input.preview_member_ids,
      loadMembers:(ids:string[])=>loadShopifyMembers(admin,ids)}));
  }
  if(Object.hasOwn(input,"bulk_commands")||Object.hasOwn(input,"apply_operation_ids")){
    if(Object.keys(input).length!==1)return json({code:"invalid_adjustment"});
    let verified:ReturnType<typeof loadShopifyMembers>|undefined;
    return json(await runWorkRewardAdjustmentBatch({
      db,session,enabled:!Object.hasOwn(input,"apply_operation_ids")||walletEnabled,
      commands:input.bulk_commands,operationIds:input.apply_operation_ids,applyWallet,
      verifyMember:async (member:string)=>{
        // Delay the Shopify read until an operation actually needs verification.
        // Already-recorded operations remain recoverable if Shopify is down.
        verified??=loadShopifyMembers(admin,[...new Set<string>(input.bulk_commands
          .map((command:Command)=>command?.member_id)
          .filter((id:string)=>typeof id==="string"&&memberPattern.test(id)))]);
        return (await verified).has(member);
      },
    }));
  }
  if(input&&typeof input==="object"&&Object.hasOwn(input,"apply_operation_id")){
    if(Object.keys(input).length!==1)return json({code:"invalid_adjustment"});
    return json(await executeWorkRewardAdjustment({
      db,session,enabled:walletEnabled,
      operationId:input.apply_operation_id,applyWallet,
    }));
  }
  return json(await recordWorkRewardAdjustment({db:env.JILL_ORDER_DESK_WORK_DB,session,enabled:true,input,
    verifyMember:async (member:string)=>(await loadShopifyMembers(admin,[member])).has(member)}));
}

const messages:Record<string,string>={
  not_enabled:"The adjustment journal is disabled in this WORK release.",
  access_denied:"An authorized WORK Owner with customer access is required.",
  invalid_search:"Use a name, email address, or customer number.",
  invalid_member:"Enter a Shopify customer ID.",
  member_unverified:"This customer could not be verified in the WORK shop.",
  source_unavailable:"The member or adjustment history is temporarily unavailable.",
  stale_revision:"The journal changed. Review the latest history and try again.",
  unconfirmed:"The write could not be confirmed. Retry the original submission.",
  recorded:"Recorded in the adjustment journal.",
  already_recorded:"The original submission was already recorded.",
  operation_conflict:"The operation ID was already used for a different adjustment.",
  invalid_adjustment:"Enter a whole number of points and a reason.",
  applied:"The adjustment was applied to the member’s Rewards balance.",
  already_applied:"The wallet had already applied this adjustment.",
  wallet_not_enabled:"Wallet execution is disabled in this WORK release.",
  insufficient_points:"The member does not have enough available points for this deduction.",
  revision_conflict:"Apply earlier journal entries before this adjustment.",
  history_capacity:"The wallet’s adjustment history is full.",
  invalid_reversal:"Only an applied adjustment without an existing reversal can be reversed.",
};
export default function WorkRewards(){
  const data=useLoaderData<typeof loader>() as Page;
  const fetcher=useFetcher<Result>();
  const walletFetcher=useFetcher<Result>();
  const [directorySelection,setDirectorySelection]=useState<string[]>([]);
  const [pending,setPending]=useState<Command|null>(null);
  const [reversal,setReversal]=useState<Entry|null>(null);
  const seen=useRef<Result|undefined>(undefined);
  const busy=fetcher.state!=="idle"||walletFetcher.state!=="idle";
  useEffect(()=>{setReversal(null);},[data.member]);
  useEffect(()=>{
    if(busy||!fetcher.data||seen.current===fetcher.data)return;
    seen.current=fetcher.data;
    if(fetcher.data.code!=="unconfirmed")setPending(null);
  },[busy,fetcher.data]);
  const submit=(command:Command)=>{
    setPending(command);
    fetcher.submit(command,{method:"POST",encType:"application/json",action:"/app/rewards"});
  };
  return <s-page heading="JILL HQ — Rewards" inlineSize="large"><s-section>
    <main className="jill-workspace__main">
      <nav aria-label="Rewards">
        <Link to="/app/rewards">Members</Link>{" · "}
        <Link to="/app/rewards?view=activity">Adjustment activity</Link>
      </nav>
      {data.view==="activity"&&<section aria-labelledby="rewards-activity">
        <h2 id="rewards-activity">Adjustment activity</h2>
        <Form method="get" action="/app/rewards" className="jill-inbox__selection-bar">
          <input type="hidden" name="view" value="activity"/>
          <label>Status <select name="status" key={data.filter} defaultValue={data.filter}>
            <option value="all">All adjustments</option>
            <option value="pending">Pending application</option>
            <option value="applied">Applied to wallet</option>
          </select></label>
          <button type="submit">Filter</button>
        </Form>
        {data.code==="activity_ready"?(data.entries?.length?<ul>{data.entries.map(entry=><li key={entry.operation_id}>
          <strong>{entry.delta>0?"+":""}{entry.delta} points</strong>
          {" · "}{entry.applied_at?"Applied":"Pending"}{" · "}{entry.reason}
          {" · "}<time dateTime={new Date(entry.created_at_ms).toISOString()}>
            {new Date(entry.created_at_ms).toLocaleString()}
          </time>
          {entry.member_id&&<>{" · "}<Link to={"?"+new URLSearchParams({member:entry.member_id})}>
            View member
          </Link></>}
        </li>)}</ul>:<p>No adjustments match this filter.</p>):<p role="status">Adjustment activity is unavailable.</p>}
        {data.truncated&&<p>Showing the 50 most recent matching adjustments.</p>}
      </section>}
      <section hidden={data.view==="activity"}>
      <h2>Member adjustment journal</h2>
      <p>Record a point grant or deduction, then apply it to the verified member wallet.</p>
      {data.member&&<Link to="/app/rewards">Member directory</Link>}
      {!data.member&&!(["not_enabled","access_denied"].includes(data.code))&&
        <Form method="get" action="/app/rewards" className="jill-inbox__selection-bar">
          <label>Search members <input name="q" type="search" maxLength={120}
            key={data.directory?.query} defaultValue={data.directory?.query}/></label>
          <button type="submit">Search</button>
        </Form>}
      {data.directory&&<section aria-label="Member directory">
        {data.can_write&&<p role="status">{directorySelection.length} selected across pages</p>}
        {data.directory.members.length?<ul>{data.directory.members.map(member=>{
          const checked=directorySelection.includes(member.id);
          return <li key={member.id}>
            {data.can_write&&<input type="checkbox" aria-label={"Select "+member.displayName} checked={checked}
              disabled={!checked&&directorySelection.length>=WORK_REWARD_MEMBER_LIMIT}
              onChange={event=>setDirectorySelection(current=>event.target.checked?
                [...current,member.id]:current.filter(id=>id!==member.id))}/>}
            <Link to={"?"+new URLSearchParams({member:member.id})}>{member.displayName}</Link>
            {" · "}{member.balance===null?"Balance unavailable":member.balance+" points"}
          </li>;
        })}</ul>:<p>No matching members.</p>}
        {data.directory.cursor&&<Link to={"?"+new URLSearchParams({q:data.directory.query})}>First page</Link>}
        {data.directory.next&&<Link to={"?"+new URLSearchParams({q:data.directory.query,after:data.directory.next})}>Next page</Link>}
        {directorySelection.length>0&&<button type="button" onClick={()=>setDirectorySelection([])}>Clear selection</button>}
      </section>}
      {data.code!=="ready"&&data.code!=="lookup"&&<p role="status">{messages[data.code]??"The journal is unavailable."}</p>}
      {data.code==="ready"&&data.member&&<>
        <h3>{data.title}</h3>
        <p>Current Shopify points balance {typeof data.current_balance==="number"?data.current_balance+" points":"unavailable"}</p>
        {data.editing&&<form className="jill-inbox__selection-bar" onSubmit={event=>{
          event.preventDefault();
          if(busy||pending||!data.member)return;
          const fields=new FormData(event.currentTarget);
          const points=Number(fields.get("points"));
          const kind=fields.get("type");
          submit({member_id:data.member,operation_id:"jill:work:reward:"+crypto.randomUUID(),
            expected_revision:data.latest_revision??data.entries?.[0]?.revision??0,delta:kind==="deduct"?-points:points,
            reason:String(fields.get("reason")??"")});
        }}>
          <label>Action <select name="type" disabled={busy||pending!==null}>
            <option value="grant">Grant points</option>
            <option value="deduct">Deduct points</option>
          </select></label>
          <label>Points <input type="number" name="points" min={1} max={2147483647} step={1}
            required disabled={busy||pending!==null}/></label>
          <label>Reason <input name="reason" maxLength={240} required disabled={busy||pending!==null}/></label>
          <button type="submit" disabled={busy||pending!==null}>Record intent</button>
        </form>}
        {fetcher.data&&<p role="status">{messages[fetcher.data.code]??"The operation is unavailable."}</p>}
        {walletFetcher.data&&<p role="status">{messages[walletFetcher.data.code]??"The wallet operation could not be confirmed."}</p>}
        {pending&&!busy&&<button type="button" onClick={()=>submit(pending)}>Retry original submission</button>}
        <h3>Adjustment history</h3>
        {reversal&&<form className="jill-inbox__selection-bar" onSubmit={event=>{
          event.preventDefault();
          if(busy||pending||!data.member||data.latest_revision===undefined)return;
          const reason=String(new FormData(event.currentTarget).get("reason")??"");
          submit({member_id:data.member,operation_id:"jill:work:reward:"+crypto.randomUUID(),
            expected_revision:data.latest_revision,delta:-reversal.delta,reason,reverses:reversal.operation_id});
          setReversal(null);
        }}>
          <p>Reverse adjustment #{reversal.revision} with a new entry of {-reversal.delta} points.</p>
          <label>Reversal reason <input name="reason" maxLength={240} required disabled={busy||pending!==null}/></label>
          <button type="submit" disabled={busy||pending!==null}>Record reversal</button>
          <button type="button" disabled={busy} onClick={()=>setReversal(null)}>Cancel</button>
        </form>}
        {data.entries?.length?<ul>{data.entries.map(entry=><li key={entry.operation_id}>
          <strong>{entry.delta>0?"+":""}{entry.delta} points {entry.applied_at?"applied":"proposed"}</strong>
          {" · "}{entry.reason}{" · "}<time dateTime={new Date(entry.created_at_ms).toISOString()}>
            {new Date(entry.created_at_ms).toLocaleString()}</time>
          {entry.reverses&&<p>Compensating reversal</p>}
          {entry.applied_at?<><p>Balance after adjustment {entry.balance_after} points</p>
            {data.can_write&&!entry.reverses&&!entry.has_reversal&&<button type="button"
              disabled={busy||pending!==null} onClick={()=>setReversal(entry)}>Reverse adjustment #{entry.revision}</button>}
            {Boolean(entry.has_reversal)&&<p>Reversal recorded</p>}
          </>:
            data.applying&&<button type="button" disabled={busy||pending!==null||data.entries?.some(
              prior=>prior.revision<entry.revision&&!prior.applied_at)}
              onClick={()=>walletFetcher.submit({apply_operation_id:entry.operation_id},
                {method:"POST",encType:"application/json",action:"/app/rewards"})}>Apply to wallet</button>}
        </li>)}</ul>:<p>No adjustment intents recorded.</p>}
        {!pending&&data.next_before&&<Link to={"?"+new URLSearchParams({member:data.member,before:String(data.next_before)})}>
          Older entries</Link>}
        {!pending&&!data.editing&&<Link to={"?"+new URLSearchParams({member:data.member})}>Latest entries</Link>}
      </>}
      {data.can_write&&<WorkRewardsBulk directorySelection={directorySelection} applying={data.applying===true} disabled={busy||pending!==null}/>}
      </section>
    </main>
  </s-section></s-page>;
}
