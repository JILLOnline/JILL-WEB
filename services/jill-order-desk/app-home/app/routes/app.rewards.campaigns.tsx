import {useEffect,useRef,useState} from "react";
import {Form,Link,useFetcher,useLoaderData,type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {loadDirectory} from "../rewards-directory.server";
import {workRewardsWallet} from "../rewards-wallet.server";
import {readBoundedCommand} from "../rewards-command.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {
  WORK_REWARD_CAMPAIGN_TEMPLATES,previewWorkRewardCampaignTrigger,distributeWorkRewardCampaign,executeWorkRewardCampaignDistribution,listWorkRewardCampaigns,readWorkRewardCampaignDistributions,normalizeWorkRewardCampaign,previewWorkRewardCampaign,
  saveWorkRewardCampaign,workRewardCampaignEnabled,workRewardCampaignDistributionEnabled,
} from "../../../work-reward-campaigns.mjs";
import "../visuals/styles/screens/hq-request-management.css";

type Definition=NonNullable<ReturnType<typeof normalizeWorkRewardCampaign>>;
type Campaign={campaign_id:string;revision:number;definition:Definition};
type Command={campaign_id:string;operation_id:string;expected_revision:number;definition:Definition};
type Distribution={campaign_id:string;member_id:string;points:number;operation_id:string;applied_at:string|null;reversed_at?:string|null;exception?:string|null};
type Totals={campaign_id:string;queued:number;points:number;applied:number;reversed:number;exceptions:number};
type Page={code:string;campaigns?:Campaign[];now?:number;directory?:Awaited<ReturnType<typeof loadDirectory>>;
  audience?:Campaign;distributions?:Distribution[];totals?:Totals[];distributionEnabled?:boolean;walletEnabled?:boolean};
type Submission=Command|{distribution:DistributionCommand}|{apply_operation_id:string};
type DistributionCommand={campaign_id:string;member_id:string;operation_id:string;expected_revision:number};
const endpoint="/app/rewards/campaigns";
const response=(data:object)=>Response.json(data,{headers:{"cache-control":"private, no-store"}});
function authenticate({request,context}:LoaderFunctionArgs|ActionFunctionArgs){
  return authenticateWorkAdminOnce<{session:unknown;admin:Parameters<typeof loadDirectory>[0]}>({scope:context.cloudflare,
    authenticate:()=>workShopify(context.cloudflare.env).authenticate.admin(request)});
}

export async function loader(args:LoaderFunctionArgs){
  const env=args.context.cloudflare.env;
  if(!workRewardCampaignEnabled(env))return response({code:"not_enabled"});
  const {session,admin}=await authenticate(args);
  const db=env.JILL_ORDER_DESK_WORK_DB;
  const model=await listWorkRewardCampaigns({db,session});
  if(model.code!=="ready")return response(model);
  const enabled=workRewardCampaignDistributionEnabled(env);
  if(!enabled)return response({...model,now:Date.now()});
  const report=await readWorkRewardCampaignDistributions({db,session});
  const params=new URL(args.request.url).searchParams;
  const audience=model.campaigns?.find((campaign:Campaign)=>campaign.campaign_id===params.get("audience"));
  const directory=audience?await loadDirectory(admin,params).catch(()=>undefined):undefined;
  return response({...model,now:Date.now(),audience,directory,distributionEnabled:report.code==="ready",
    walletEnabled:workRewardsWallet(env as Parameters<typeof workRewardsWallet>[0]).enabled,
    totals:report.totals,distributions:report.distributions});
}

export async function action(args:ActionFunctionArgs){
  const {request,context}=args;
  const env=context.cloudflare.env;
  if(!workRewardCampaignEnabled(env)||request.method!=="POST"||
    request.headers.get("origin")!==new URL(request.url).origin)return response({code:"access_denied"});
  const {session,admin}=await authenticate(args);
  let input;
  try{input=await readBoundedCommand(request);}catch{return response({code:"invalid_campaign"});}
  if(input&&Object.hasOwn(input,"apply_operation_id")){
    if(!workRewardCampaignDistributionEnabled(env)||Object.keys(input).length!==1)
      return response({code:"access_denied"});
    const wallet=workRewardsWallet(env as Parameters<typeof workRewardsWallet>[0]);
    return response(await executeWorkRewardCampaignDistribution({
      db:env.JILL_ORDER_DESK_WORK_DB,session,operationId:input.apply_operation_id,...wallet,
    }));
  }
  if(input?.distribution){
    if(!workRewardCampaignDistributionEnabled(env))return response({code:"access_denied"});
    return response(await distributeWorkRewardCampaign({db:env.JILL_ORDER_DESK_WORK_DB,session,input:input.distribution,
      loadMemberTags:async (member:string)=>{
        const source=await admin.graphql("query CampaignMemberTags($id: ID!) { customer(id: $id) { id tags } }",
          {variables:{id:member}});
        if(!source.ok)return null;
        const payload=await source.json() as {errors?:unknown[];data?:{customer?:{id:string;tags:string[]}}};
        const customer=payload.data?.customer;
        return !payload.errors?.length&&customer?.id===member?customer.tags:null;
      }}));
  }
  return response(await saveWorkRewardCampaign({db:env.JILL_ORDER_DESK_WORK_DB,session,input}));
}

const defaults:Required<Definition>={name:"",starts_at:"",ends_at:"",points_per_member:1,points_budget:100,member_limit:100,required_tag:"",state:"draft",trigger:"manual",threshold:0};
const feedback:Record<string,string>={
  saved:"Campaign draft saved.",
  already_saved:"The original campaign draft was saved.",
  invalid_campaign:"Enter a valid date range, points budget and distribution limit.",
  unconfirmed:"The save could not be confirmed. Retry the original submission.",
  stale_revision:"This draft changed. Review the current revision before saving again.",
  operation_conflict:"This submission ID is already associated with another edit.",
  queued:"Queued in the wallet adjustment journal.",
  already_queued:"The original distribution was already queued.",
  already_participating:"This member already participates in the campaign.",
  member_ineligible:"The member does not satisfy the campaign tag rule.",
  member_unverified:"Shopify could not verify this member.",
  outside_window:"The campaign is outside its distribution window.",
  requires_event_source:"This template requires its verified event source.",
  campaign_unavailable:"Schedule and resume this campaign before distributing.",
  campaign_changed_or_limit_reached:"The campaign changed or reached a distribution limit.",
  applied:"The wallet applied the original award.",
  already_applied:"The wallet had already applied the original award.",
  revision_conflict:"Apply earlier member adjustments before retrying.",
  history_capacity:"The member wallet has reached its supported history capacity.",
  wallet_not_enabled:"Wallet execution is disabled.",
  access_denied:"An authorized WORK Owner is required.",
};

export default function WorkRewardCampaigns(){
  const page=useLoaderData<typeof loader>() as Page;
  const fetcher=useFetcher<{code:string}>();
  const [editor,setEditor]=useState<Campaign|null>(null);
  const [draft,setDraft]=useState(defaults);
  const [exampleTag,setExampleTag]=useState("");
  const [exampleThreshold,setExampleThreshold]=useState(0);
  const [pending,setPending]=useState<Submission|null>(null);
  const handled=useRef<typeof fetcher.data>(undefined);
  const busy=fetcher.state!=="idle";
  useEffect(()=>{
    if(busy||!fetcher.data||fetcher.data===handled.current)return;
    handled.current=fetcher.data;
    if(fetcher.data.code!=="unconfirmed")setPending(null);
    if(["saved","already_saved"].includes(fetcher.data.code))setEditor(null);
  },[busy,fetcher.data]);
  const open=(source?:Campaign,duplicate=false)=>{
    const definition={...defaults,...source?.definition};
    setDraft(duplicate?{...definition,name:(definition.name+" copy").slice(0,100),state:"draft"}:definition);
    setEditor(source&&!duplicate?source:{campaign_id:crypto.randomUUID(),revision:0,definition});
  };
  const submit=(command:Submission)=>{
    setPending(command);
    fetcher.submit(command,{method:"POST",encType:"application/json",action:endpoint});
  };
  const definition=normalizeWorkRewardCampaign(draft);
  const preview=definition&&previewWorkRewardCampaign(definition,exampleTag?[exampleTag]:[],page.now??0);
  const template=WORK_REWARD_CAMPAIGN_TEMPLATES[draft.trigger as keyof typeof WORK_REWARD_CAMPAIGN_TEMPLATES];
  const locked=busy||pending!==null;
  return <s-page heading="Rewards campaigns" inlineSize="large"><s-section>
    <main className="jill-workspace__main">
      <Link to="/app/rewards">Rewards members</Link>
      {page.code!=="ready"?<p role="status">Campaign drafts are unavailable.</p>:<>
        <button type="button" disabled={locked||editor!==null} onClick={()=>open()}>New campaign</button>
        {fetcher.data&&<p role="status">{feedback[fetcher.data.code]??"Campaign save unavailable."}</p>}
        {pending&&!busy&&<button type="button" onClick={()=>submit(pending)}>Retry original save</button>}
        {editor&&<form onSubmit={event=>{
          event.preventDefault();
          if(!locked&&definition)submit({campaign_id:editor.campaign_id,operation_id:crypto.randomUUID(),
            expected_revision:editor.revision,definition});
        }}>
          <h2>{editor.revision?"Edit campaign draft":"New campaign draft"}</h2>
          <fieldset disabled={locked} className="jill-inbox__selection-bar">
            <label>Campaign name <input required maxLength={100} value={draft.name}
              onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
            <label>Starts (UTC) <input type="datetime-local" required value={draft.starts_at.slice(0,16)}
              onChange={event=>setDraft({...draft,starts_at:event.target.value?event.target.value+":00.000Z":""})}/></label>
            <label>Ends (UTC) <input type="datetime-local" required value={draft.ends_at.slice(0,16)}
              onChange={event=>setDraft({...draft,ends_at:event.target.value?event.target.value+":00.000Z":""})}/></label>
            <label>Distribution status <select value={draft.state}
              onChange={event=>setDraft({...draft,state:event.target.value})}>
              <option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="paused">Paused</option>
            </select></label>
            <label>Campaign template <select value={draft.trigger}
              onChange={event=>{
                const trigger=event.target.value as keyof typeof WORK_REWARD_CAMPAIGN_TEMPLATES;
                setDraft({...draft,trigger,threshold:WORK_REWARD_CAMPAIGN_TEMPLATES[trigger].minimum??0});
              }}>
              {Object.entries(WORK_REWARD_CAMPAIGN_TEMPLATES).map(([key,option])=>
                <option key={key} value={key}>{option.label}</option>)}
            </select></label>
            {template.conditionLabel&&<label>{template.conditionLabel}
              <input type="number" min={template.minimum} max={template.maximum} step={1} required
                value={draft.threshold||""} onChange={event=>setDraft({...draft,threshold:event.target.valueAsNumber})}/>
            </label>}
            <label>Required Shopify tag <input maxLength={100} value={draft.required_tag}
              onChange={event=>setDraft({...draft,required_tag:event.target.value})}/></label>
            {([
              ["points_per_member","Points per member",1_000_000],
              ["points_budget","Total points budget",1_000_000_000],
              ["member_limit","Maximum members",1_000_000],
            ] as const).map(([field,label,max])=><label key={field}>{label}
              <input type="number" min={1} max={max} step={1} required value={draft[field]||""}
                onChange={event=>setDraft({...draft,[field]:event.target.valueAsNumber})}/>
            </label>)}
            <button type="submit" disabled={!definition}>Save draft</button>
            <button type="button" onClick={()=>setEditor(null)}>Cancel</button>
          </fieldset>
          {preview&&<section aria-label="Campaign preview">
            <h3>Eligibility and budget preview</h3>
            <p>Maximum recipients within both limits {preview.capacity.toLocaleString()}</p>
            <label>Example customer tag <input value={exampleTag}
              onChange={event=>setExampleTag(event.target.value)}/></label>
            {template.conditionLabel&&<label>Example value <input type="number" min={0}
              value={exampleThreshold} onChange={event=>setExampleThreshold(event.target.valueAsNumber)}/></label>}
            {draft.trigger!=="manual"&&<p>{previewWorkRewardCampaignTrigger(definition,{
              type:draft.trigger,eligibleSubtotalCents:exampleThreshold,inactiveDays:exampleThreshold,
            })?"The example meets the trigger condition.":"A qualifying event is required."}</p>}
            <p>{preview.tagMatch?"Example matches the tag rule.":"Example does not match the tag rule."}</p>
          </section>}
        </form>}
        <h2>Promotional calendar</h2>
        <p>Drafts are available for review and preview.</p>
        {page.campaigns?.length?<ul>{[...page.campaigns].sort((a,b)=>
          a.definition.starts_at.localeCompare(b.definition.starts_at)).map(campaign=><li key={campaign.campaign_id}>
          <strong>{campaign.definition.name}</strong>{" · "}
          <time dateTime={campaign.definition.starts_at}>{campaign.definition.starts_at.slice(0,16).replace("T"," ")} UTC</time>
          {" to "}<time dateTime={campaign.definition.ends_at}>{campaign.definition.ends_at.slice(0,16).replace("T"," ")} UTC</time>
          {" · "}{campaign.definition.state??"draft"}{" · "}{previewWorkRewardCampaign(campaign.definition,[],page.now??0).phase}
          {page.totals?.filter(total=>total.campaign_id===campaign.campaign_id).map(total=>
            <p key={total.campaign_id}>{total.queued-total.applied-total.exceptions} queued · {total.applied-total.reversed} applied · {total.exceptions} exceptions · {total.reversed} reversed · {total.points} points reserved</p>)}
          {page.distributionEnabled&&<>{" "}<Link to={"?"+new URLSearchParams({audience:campaign.campaign_id})}>Select audience</Link></>}
          {" "}<button type="button" disabled={locked||editor!==null} onClick={()=>open(campaign)}>Edit</button>
          {" "}<button type="button" disabled={locked||editor!==null} onClick={()=>open(campaign,true)}>Duplicate</button>
        </li>)}</ul>:<p>No campaign drafts yet.</p>}
        {page.audience&&page.distributionEnabled&&<section aria-label="Campaign audience">
          <h2>Audience for {page.audience.definition.name}</h2>
          <Form method="get" action={endpoint} className="jill-inbox__selection-bar">
            <input type="hidden" name="audience" value={page.audience.campaign_id}/>
            <label>Search Shopify customers <input type="search" name="q" maxLength={120}
              key={page.directory?.query} defaultValue={page.directory?.query}/></label>
            <button type="submit" disabled={locked}>Search</button>
          </Form>
          {page.directory?<ul>{page.directory.members.map(member=><li key={member.id}>
            {member.displayName}{" "}
            <button type="button" disabled={locked||editor!==null||page.audience?.definition.state!=="scheduled"||
              (page.audience.definition.trigger??"manual")!=="manual"}
              onClick={()=>{
                const campaign=page.audience;
                if(campaign&&confirm("Queue "+campaign.definition.points_per_member+" points for "+member.displayName+"?"))
                  submit({distribution:{campaign_id:campaign.campaign_id,member_id:member.id,
                    operation_id:crypto.randomUUID(),expected_revision:campaign.revision}});
              }}>Queue points for {member.displayName}</button>
          </li>)}</ul>:<p role="status">The Shopify audience is unavailable.</p>}
          {page.directory?.next&&<Link to={"?"+new URLSearchParams({audience:page.audience.campaign_id,
            q:page.directory.query,after:page.directory.next})}>Next audience page</Link>}
        </section>}
        {page.distributionEnabled&&<section aria-label="Recent campaign distributions">
          <h2>Recent distributions</h2>
          {page.distributions?.length?<ul>{page.distributions.map(item=><li key={item.operation_id}>
            {page.campaigns?.find(campaign=>campaign.campaign_id===item.campaign_id)?.definition.name??"Campaign"}
            {" · "}{item.points} points{" · "}{item.reversed_at?"Reversed":item.applied_at?"Applied":item.exception==="unconfirmed"?
              "Application unconfirmed":item.exception?"Failed · "+(feedback[item.exception]??item.exception):"Pending wallet application"}{" · "}
            <Link to={"/app/rewards?"+new URLSearchParams({member:item.member_id})}>Open member journal</Link>
            {page.walletEnabled&&!item.applied_at&&<button type="button" disabled={locked||editor!==null} onClick={()=>{
              if(confirm("Apply the original "+item.points+"-point award?"))submit({apply_operation_id:item.operation_id});
            }}>{item.exception?"Retry original award":"Apply award"}</button>}
          </li>)}</ul>:<p>No distributions yet.</p>}
        </section>}
      </>}
    </main>
  </s-section></s-page>;
}
