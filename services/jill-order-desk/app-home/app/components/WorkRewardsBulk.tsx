import {useEffect,useRef,useState} from "react";
import {useFetcher} from "react-router";
import {WORK_REWARD_BATCH_SIZE,WORK_REWARD_MEMBER_LIMIT} from "../../../work-reward-adjustment-journal.mjs";

type Member={member_id:string;title?:string;balance?:number|null;expected_revision?:number;verified:boolean};
type Command={member_id:string;expected_revision:number;operation_id:string;delta:number;reason:string};
type Entry=Command&{record?:string;apply?:string};
type BulkResult={code:string;members?:Member[];results?:{operation_id:string;code:string}[]};
type Phase="record"|"apply";
type Job={phase:Phase;chunk:Entry[];remaining:Entry[]};

const endpoint="/app/rewards";
const recorded=(entry:Entry)=>entry.record==="recorded"||entry.record==="already_recorded";
const applied=(entry:Entry)=>entry.apply==="applied"||entry.apply==="already_applied";
const outcome:Record<string,string>={
  recorded:"Journaled",already_recorded:"Already journaled",
  applied:"Applied",already_applied:"Already applied",unconfirmed:"Unconfirmed",
  member_unverified:"Member unavailable",stale_revision:"Journal changed",
  operation_conflict:"Operation conflict",insufficient_points:"Insufficient points",
  revision_conflict:"Earlier adjustment still pending",access_denied:"Access denied",
  not_enabled:"Unavailable",wallet_not_enabled:"Wallet execution unavailable",
  history_capacity:"Wallet history full",invalid_adjustment:"Invalid adjustment",
};
const shortId=(value:string)=>value.split("/").at(-1);

export function WorkRewardsBulk({applying,disabled,directorySelection}:{applying:boolean;disabled:boolean;directorySelection:string[]}){
  const preview=useFetcher<BulkResult>();
  const batch=useFetcher<BulkResult>();
  const [selected,setSelected]=useState<Set<string>>(new Set());
  const [entries,setEntries]=useState<Entry[]>([]);
  const [processing,setProcessing]=useState(false);
  const [review,setReview]=useState<{selection:string[];previous?:BulkResult}|null>(null);
  const pending=useRef<Job|null>(null);
  const seenBatch=useRef<BulkResult|undefined>(undefined);
  // The directory replaces its selection array on every edit, including Clear.
  // A new review must receive its own result before Record becomes available.
  const currentReview=review?.selection===directorySelection && preview.state==="idle" &&
    preview.data!==undefined && preview.data!==review.previous;
  const members=preview.data?.members??[];
  const reviewed=currentReview && preview.data?.code==="members_ready" &&
    members.length===directorySelection.length &&
    members.every((member,index)=>member.member_id===directorySelection[index]);
  const verified=members.filter(member=>member.verified&&typeof member.expected_revision==="number");
  const busy=disabled||processing||preview.state!=="idle";
  const dispatch=(phase:Phase,work:Entry[])=>{
    const chunk=work.slice(0,WORK_REWARD_BATCH_SIZE);
    pending.current={phase,chunk,remaining:work.slice(WORK_REWARD_BATCH_SIZE)};
    setProcessing(true);
    const request:Record<string,Command[]|string[]>=phase==="record"?{bulk_commands:chunk.map(({member_id,expected_revision,operation_id,delta,reason})=>
      ({member_id,expected_revision,operation_id,delta,reason}))}:{apply_operation_ids:chunk.map(row=>row.operation_id)};
    batch.submit(request,{method:"post",encType:"application/json",action:endpoint});
  };
  useEffect(()=>{
    if(reviewed)setSelected(new Set((preview.data?.members??[])
      .filter(member=>member.verified&&typeof member.expected_revision==="number")
      .map(member=>member.member_id)));
  },[preview.data,reviewed]);
  useEffect(()=>{
    const job=pending.current;
    const response=batch.data;
    if(!job||batch.state!=="idle"||!response||seenBatch.current===response)return;
    seenBatch.current=response;
    const results=new Map(response.results?.map(item=>[item.operation_id,item.code]));
    const submitted=new Set(job.chunk.map(row=>row.operation_id));
    setEntries(current=>current.map(row=>submitted.has(row.operation_id)?{
      ...row,[job.phase]:results.get(row.operation_id)??
        (response.code==="batch_complete"?"unconfirmed":response.code),
    }:row));
    if(job.remaining.length)dispatch(job.phase,job.remaining);
    else{
      pending.current=null;
      setProcessing(false);
    }
  },[batch.data,batch.state]);
  const unconfirmed=entries.filter(row=>row.record==="unconfirmed");
  const readyToApply=entries.filter(row=>recorded(row)&&!applied(row));
  const unresolved=entries.some(row=>row.record==="unconfirmed"||row.apply==="unconfirmed");

  return <section aria-labelledby="bulk-rewards-heading">
    <h3 id="bulk-rewards-heading">Bulk member adjustments</h3>
    {entries.length===0&&directorySelection.length>0&&<button type="button" disabled={busy} onClick={()=>{
      setReview({selection:directorySelection,previous:preview.data});
      setSelected(new Set());
      preview.submit({preview_member_ids:directorySelection},{method:"post",encType:"application/json",action:endpoint});
    }}>Review {directorySelection.length} selected members</button>}
    {entries.length===0&&currentReview&&!reviewed&&
      <p role="status">{preview.data?.code==="invalid_members"?"Enter valid, unique Shopify customer IDs.":"Members could not be verified."}</p>}
    {entries.length===0&&reviewed&&members.length>0&&<>
      <p role="status">{selected.size} verified members selected. {members.length-verified.length} unavailable.</p>
      <ul>{members.map(member=><li key={member.member_id}>
        <label><input type="checkbox" disabled={busy||!member.verified} checked={selected.has(member.member_id)}
          onChange={event=>setSelected(current=>{
            const next=new Set(current);
            if(event.target.checked)next.add(member.member_id);else next.delete(member.member_id);
            return next;
          })}/> {member.title??shortId(member.member_id)}
          {member.verified?" · "+(typeof member.balance==="number"?member.balance+" points":"Balance unavailable"):" · Could not verify"}
        </label>
      </li>)}</ul>
      <form className="jill-inbox__selection-bar" onSubmit={event=>{
        event.preventDefault();
        if(!reviewed||busy||pending.current||!selected.size)return;
        const values=new FormData(event.currentTarget);
        const points=Number(values.get("points"));
        const delta=values.get("action")==="deduct"?-points:points;
        const reason=String(values.get("reason")??"");
        const next=verified.filter(row=>selected.has(row.member_id)).map(row=>({
          member_id:row.member_id,expected_revision:row.expected_revision!,
          operation_id:"jill:work:reward:"+crypto.randomUUID(),delta,reason,
        }));
        setEntries(next);
        dispatch("record",next);
      }}>
        <label>Bulk action <select name="action" disabled={busy}>
          <option value="grant">Grant points</option><option value="deduct">Deduct points</option>
        </select></label>
        <label>Points per member <input name="points" type="number" min={1} max={2147483647} step={1}
          required disabled={busy}/></label>
        <label>Bulk adjustment reason <input name="reason" maxLength={240} required disabled={busy}/></label>
        <button type="submit" disabled={busy||!selected.size}>Record {selected.size} adjustments</button>
      </form>
    </>}
    {entries.length>0&&<>
      <p role="status">{processing?"Processing. ":""}{entries.filter(recorded).length} of {entries.length} journaled · {entries.filter(applied).length} applied</p>
      <ul>{entries.map(row=><li key={row.operation_id}>
        {members.find(member=>member.member_id===row.member_id)?.title??shortId(row.member_id)}
        {" · "}{row.delta>0?"+":""}{row.delta} points · {outcome[row.apply??row.record??""]??"Pending"}
      </li>)}</ul>
      <div className="jill-inbox__selection-bar">
        {unconfirmed.length>0&&<button type="button" disabled={busy} onClick={()=>dispatch("record",unconfirmed)}>
          Retry original journal operations ({unconfirmed.length})
        </button>}
        {applying&&readyToApply.length>0&&<button type="button" disabled={busy} onClick={()=>{
          if(window.confirm(`Apply ${readyToApply.length} journaled adjustments to verified member wallets?`))
            dispatch("apply",readyToApply);
        }}>Apply or retry {readyToApply.length} journaled adjustments</button>}
        <button type="button" disabled={busy} onClick={()=>{
          if(unresolved&&!window.confirm("This batch has unconfirmed operations. Start a new batch anyway?"))return;
          setEntries([]);setReview(null);setSelected(new Set());
        }}>Start a new batch</button>
      </div>
    </>}
  </section>;
}
