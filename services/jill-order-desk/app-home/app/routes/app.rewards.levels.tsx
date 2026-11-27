import {useEffect,useRef,useState} from "react";
import {Link,useFetcher,useLoaderData,type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {readBoundedCommand} from "../rewards-command.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {readWorkRewardLevels,saveWorkRewardLevels,workRewardLevelProgress,workRewardLevelsEnabled}
  from "../../../work-reward-levels.mjs";
import "../visuals/styles/screens/hq-request-management.css";

type Level={name:string;minimum:number;benefit:string};
type Policy={code:string;revision?:number;levels?:Level[]};
type Command={operation_id:string;expected_revision:number;levels:Level[]};
const endpoint="/app/rewards/levels";
const json=(model:object)=>Response.json(model,{headers:{"cache-control":"private, no-store"}});
const baseLevel={name:"",minimum:0,benefit:""};
function authenticate({request,context}:LoaderFunctionArgs|ActionFunctionArgs){
  return authenticateWorkAdminOnce<{session:unknown}>({scope:context.cloudflare,
    authenticate:()=>workShopify(context.cloudflare.env).authenticate.admin(request)});
}

export async function loader(args:LoaderFunctionArgs){
  const env=args.context.cloudflare.env;
  if(!workRewardLevelsEnabled(env))return json({code:"not_enabled"});
  const {session}=await authenticate(args);
  return json(await readWorkRewardLevels({db:env.JILL_ORDER_DESK_WORK_DB,session}));
}

export async function action(args:ActionFunctionArgs){
  const {request,context}=args;
  const env=context.cloudflare.env;
  if(!workRewardLevelsEnabled(env)||request.method!=="POST"||
    request.headers.get("origin")!==new URL(request.url).origin)return json({code:"access_denied"});
  const {session}=await authenticate(args);
  let input;
  try{input=await readBoundedCommand(request);}catch{return json({code:"invalid_levels"});}
  return json(await saveWorkRewardLevels({db:env.JILL_ORDER_DESK_WORK_DB,session,input}));
}

const messages:Record<string,string>={
  saved:"Level configuration saved.",already_saved:"The original save was confirmed.",
  invalid_levels:"Use unique names and increasing whole-point thresholds starting at zero.",
  stale_revision:"The saved configuration changed. Review the latest version before editing again.",
  unconfirmed:"Could not confirm the save. Retry the original submission.",
};

export default function WorkRewardsLevels(){
  const policy=useLoaderData<typeof loader>() as Policy;
  const fetcher=useFetcher<{code:string}>();
  const [editor,setEditor]=useState<{revision:number;levels:Level[]}|null>(null);
  const [pending,setPending]=useState<Command|null>(null);
  const [earned,setEarned]=useState(0);
  const seen=useRef<typeof fetcher.data>(undefined);
  const busy=fetcher.state!=="idle";
  useEffect(()=>{
    if(busy||!fetcher.data||seen.current===fetcher.data)return;
    seen.current=fetcher.data;
    if(fetcher.data.code!=="unconfirmed")setPending(null);
    if(["saved","already_saved"].includes(fetcher.data.code))setEditor(null);
  },[busy,fetcher.data]);
  const levels=editor?.levels??policy.levels??[];
  const progress=workRewardLevelProgress(levels,earned);
  const locked=busy||pending!==null;
  const submit=(command:Command)=>{
    setPending(command);
    fetcher.submit(command,{method:"POST",encType:"application/json",action:endpoint});
  };
  return <s-page heading="Rewards Levels" inlineSize="large"><s-section>
    <main className="jill-workspace__main">
      <Link to="/app/rewards">Rewards members</Link>
      {policy.code!=="ready"?<p>Level configuration is unavailable.</p>:<>
        <p>Qualify members using lifetime points earned from purchases.</p>
        {fetcher.data&&<p role="status">{messages[fetcher.data.code]??"Level configuration could not be saved."}</p>}
        {!editor&&<button type="button" disabled={locked} onClick={()=>setEditor({
          revision:policy.revision??0,levels:levels.length?levels:[baseLevel],
        })}>Edit Levels</button>}
        {editor?<form onSubmit={event=>{
          event.preventDefault();
          if(!locked&&workRewardLevelProgress(levels,0)&&editor.revision===policy.revision)submit({operation_id:crypto.randomUUID(),expected_revision:editor.revision,levels});
        }}>
          <fieldset disabled={locked}>
            <legend>Level names, thresholds and benefits</legend>
            {levels.map((level,index)=><div key={index} className="jill-inbox__selection-bar">
              <label>Name <input required maxLength={60} value={level.name} onChange={event=>
                setEditor({...editor,levels:levels.map((row,i)=>i===index?{...row,name:event.target.value}:row)})}/></label>
              <label>Minimum lifetime points <input type="number" min={0} max={1000000000} step={1} required
                value={Number.isNaN(level.minimum)?"":level.minimum} onChange={event=>
                  setEditor({...editor,levels:levels.map((row,i)=>i===index?{...row,minimum:event.target.valueAsNumber}:row)})}/></label>
              <label>Benefit <input maxLength={240} value={level.benefit} onChange={event=>
                setEditor({...editor,levels:levels.map((row,i)=>i===index?{...row,benefit:event.target.value}:row)})}/></label>
              <button type="button" disabled={levels.length===1}
                onClick={()=>setEditor({...editor,levels:levels.filter((_,i)=>i!==index)})}>Remove Level</button>
            </div>)}
            <button type="button" disabled={levels.length>=12} onClick={()=>setEditor({...editor,
              levels:[...levels,{...baseLevel,minimum:(levels.at(-1)?.minimum??0)+1}]})}>Add Level</button>
            <button type="submit" disabled={!workRewardLevelProgress(levels,0)||editor.revision!==policy.revision}>Save Levels</button>
            <button type="button" onClick={()=>setEditor(null)}>Discard changes</button>
          </fieldset>
        </form>:levels.length?<ol>{levels.map(level=><li key={level.name}>
          <strong>{level.name}</strong>{" · "}{level.minimum.toLocaleString()} lifetime points
          {level.benefit&&<p>{level.benefit}</p>}
        </li>)}</ol>:<p>No Levels configured.</p>}
        {pending&&!busy&&<button type="button" onClick={()=>submit(pending)}>Retry original save</button>}
        {levels.length>0&&<section aria-label="Qualification preview">
          <h2>Qualification preview</h2>
          <label>Example lifetime points <input type="number" min={0} step={1} value={Number.isNaN(earned)?"":earned}
            onChange={event=>setEarned(event.target.valueAsNumber)}/></label>
          {progress?.current&&<p>Qualifies for {progress.current.name}.
            {progress.next&&" "+progress.remaining+" more points to "+progress.next.name+"."}</p>}
        </section>}
      </>}
    </main>
  </s-section></s-page>;
}
