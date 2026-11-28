import {useState} from "react";
import {Form,Link,useFetcher,useLoaderData,type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {workRewardsWallet} from "../rewards-wallet.server";
import {readBoundedCommand} from "../rewards-command.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {readWorkRewardAutomation,retryWorkRewardAutomation,workRewardAutomationEnabled}
  from "../../../work-reward-automation.mjs";
import {workRewardGiveawayAutomaticDrawEnabled} from "../../../work-reward-giveaways.mjs";
import {executeWorkRewardCampaignDistribution,readWorkRewardCampaignExceptions,workRewardCampaignDistributionEnabled} from "../../../work-reward-campaigns.mjs";
import "../visuals/styles/screens/hq-request-management.css";

type Run={id:string;source:string;outcome:string|null;examined:number|null;started_at:number;retryable:boolean;interrupted:boolean};
type Exception={operation_id:string;exception:string;member_id:string;points:number};
type Page={code:string;canApply?:boolean;exceptionNext?:string|null;exceptionSearch?:string;search?:string;status?:string;next?:string|null;runs?:Run[];exceptions?:Exception[];campaigns?:boolean;campaignReportUnavailable?:boolean;canRetry?:boolean};
type Retry={id:string;retry_of:string}|{apply_operation_id:string};
const endpoint="/app/rewards/automation";
const json=(value:object)=>Response.json(value,{headers:{"cache-control":"private, no-store"}});
function authenticate({request,context}:LoaderFunctionArgs|ActionFunctionArgs){
  return authenticateWorkAdminOnce<{session:unknown}>({scope:context.cloudflare,
    authenticate:()=>workShopify(context.cloudflare.env).authenticate.admin(request)});
}

export async function loader(args:LoaderFunctionArgs){
  const env=args.context.cloudflare.env;
  if(!workRewardAutomationEnabled(env))return json({code:"not_enabled"});
  const {session}=await authenticate(args);
  const db=env.JILL_ORDER_DESK_WORK_DB;
  const params=new URL(args.request.url).searchParams;
  const history=await readWorkRewardAutomation({db,session,search:params.get("q")??"",
    status:params.get("status")??"all",beforeId:params.get("before")});
  if(history.code!=="ready")return json(history);
  const campaigns=workRewardCampaignDistributionEnabled(env);
  const exceptionSearch=params.get("exception_q")??"";
  const report=campaigns?await readWorkRewardCampaignExceptions({db,session,search:exceptionSearch,
    before:params.get("exception_before")}):null;
  return json({...history,exceptions:report?.exceptions,exceptionNext:report?.next,exceptionSearch,campaigns,campaignReportUnavailable:campaigns&&report?.code!=="ready",
    canRetry:workRewardGiveawayAutomaticDrawEnabled(env),
    canApply:campaigns&&workRewardsWallet(env as Parameters<typeof workRewardsWallet>[0]).enabled});
}

export async function action(args:ActionFunctionArgs){
  const {request,context}=args;
  const env=context.cloudflare.env;
  if(!workRewardAutomationEnabled(env)||request.method!=="POST"||
    request.headers.get("origin")!==new URL(request.url).origin)return json({code:"access_denied"});
  const {session}=await authenticate(args);
  let input;
  try{input=await readBoundedCommand(request);}catch{return json({code:"invalid_operation"});}
  if(input&&Object.hasOwn(input,"apply_operation_id")){
    if(!workRewardCampaignDistributionEnabled(env)||Object.keys(input).length!==1)
      return json({code:"access_denied"});
    const wallet=workRewardsWallet(env as Parameters<typeof workRewardsWallet>[0]);
    return json(await executeWorkRewardCampaignDistribution({
      db:env.JILL_ORDER_DESK_WORK_DB,session,operationId:input.apply_operation_id,...wallet,
    }));
  }
  if(!workRewardGiveawayAutomaticDrawEnabled(env))return json({code:"access_denied"});
  return json(await retryWorkRewardAutomation({db:env.JILL_ORDER_DESK_WORK_DB,session,input,enabled:true}));
}

export default function RewardsAutomation(){
  const page=useLoaderData<typeof loader>() as Page;
  const fetcher=useFetcher<{code:string}>();
  const [pending,setPending]=useState<Retry|null>(null);
  const busy=fetcher.state!=="idle";
  const uncertain=fetcher.data?.code==="unconfirmed";
  const submit=(command:NonNullable<typeof pending>)=>{
    setPending(command);
    fetcher.submit(command,{method:"POST",action:endpoint,encType:"application/json"});
  };
  return <s-page heading="Rewards automation" inlineSize="large"><s-section>
    <main className="jill-workspace__main">
      <Link to="/app/rewards">Rewards members</Link>
      {page.code!=="ready"?<p role="status">Automation history is unavailable.</p>:<>
        <h2>Job history</h2>
        <Form method="get" action={endpoint} className="jill-inbox__selection-bar">
          <label>Search jobs <input name="q" type="search" maxLength={100} key={page.search} defaultValue={page.search}/></label>
          <label>Execution status <select name="status" key={page.status} defaultValue={page.status}>
            <option value="all">All</option><option value="processed">Completed</option>
            <option value="source_unavailable">Failed</option><option value="interrupted">Interrupted</option>
            <option value="running">Running</option>
          </select></label>
          <button type="submit">Filter</button>
        </Form>
        {fetcher.data&&<p role="status">{["processed","applied","already_applied"].includes(fetcher.data.code)?"Retry completed.":
          uncertain?"Retry could not be confirmed. Retry the original submission.":"The retry did not complete."}</p>}
        {uncertain&&pending&&("apply_operation_id" in pending?page.canApply:page.canRetry)&&<button type="button" disabled={busy} onClick={()=>submit(pending)}>
          Retry original submission
        </button>}
        {page.runs?.length?<ul>{page.runs.map(run=><li key={run.id}>
          <strong>Giveaway drawing</strong>{" · "}{run.source==="retry"?"Manual retry":"Scheduled"}
          {" · "}<time dateTime={new Date(run.started_at).toISOString()}>{new Date(run.started_at).toLocaleString()}</time>
          {" · "}{run.outcome==="processed"?"Completed":run.outcome==="source_unavailable"?"Failed":run.interrupted?"Interrupted":"Awaiting result"}
          {run.examined!==null&&" · "+run.examined+" giveaways checked"}
          {page.canRetry&&run.retryable&&<button type="button" disabled={busy||uncertain}
            onClick={()=>submit({id:crypto.randomUUID(),retry_of:run.id})}>Retry drawing job</button>}
        </li>)}</ul>:<p>No scheduled jobs have run.</p>}
        {page.next&&<Link to={"?"+new URLSearchParams({q:page.search??"",status:page.status??"all",before:page.next})}>
          Older jobs
        </Link>}
        {page.campaigns&&<section aria-label="Campaign exceptions">
          <h2>Outstanding campaign exceptions</h2>
          <Form method="get" action={endpoint} className="jill-inbox__selection-bar">
            <input type="hidden" name="q" value={page.search??""}/>
            <input type="hidden" name="status" value={page.status??"all"}/>
            <label>Search member, operation or exception <input name="exception_q" type="search"
              maxLength={100} key={page.exceptionSearch} defaultValue={page.exceptionSearch}/></label>
            <button type="submit">Search exceptions</button>
          </Form>
          <Link to="/app/rewards/campaigns">Review and retry campaign awards</Link>
          {page.campaignReportUnavailable?<p>Campaign exceptions are unavailable.</p>:page.exceptions?.length?
            <ul>{page.exceptions.map(item=><li key={item.operation_id}>{item.points} points{" · "}
              {item.exception.replaceAll("_"," ")}{" · "}
              <Link to={"/app/rewards?"+new URLSearchParams({member:item.member_id})}>Open member journal</Link>
              {page.canApply&&<button type="button" disabled={busy||uncertain} onClick={()=>{
                if(confirm("Retry the original "+item.points+"-point award?"))submit({apply_operation_id:item.operation_id});
              }}>Retry original award</button>}
            </li>)}</ul>:<p>No outstanding campaign exceptions match.</p>}
          {page.exceptionNext&&<Link to={"?"+new URLSearchParams({q:page.search??"",status:page.status??"all",
            exception_q:page.exceptionSearch??"",exception_before:page.exceptionNext})}>Older exceptions</Link>}
        </section>}
      </>}
    </main>
  </s-section></s-page>;
}
