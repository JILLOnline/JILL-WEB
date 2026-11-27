import {useState} from "react";
import {useFetcher} from "react-router";
import {WORK_INTERNAL_STAGES,WORK_STATUS_TRANSITIONS} from "../../../merchant-command-contract.mjs";
import {customerStatusLabel,internalStatusLabel} from "../../../inbox-display.mjs";
import {useWorkManagementBatch} from "./useWorkManagementBatch";

type Row={submission_id:string;revision:number;customer_status:string;internal_status:string};
type Result={operation_id:string;submission_id:string;ok:boolean;code:string};
type Command=Record<string,string>&{operation_id:string};

export function WorkRequestBulkEdit({rows,disabled,onSaved}:{
  rows:Row[];disabled:boolean;onSaved:(ids:string[])=>void;
}){
  const fetcher=useFetcher<{results?:Result[]}>();
  const [status,setStatus]=useState("");
  const [stage,setStage]=useState("");
  const [summary,setSummary]=useState("");
  const batch=useWorkManagementBatch<Command,Result>({
    state:fetcher.state,data:fetcher.data,batchSize:5,
    send:commands=>fetcher.submit(commands,{method:"POST",action:"/app/requests/command",
      encType:"application/json"}),
    shouldRetry:result=>result.code==="commit_unconfirmed",
    onFinished:(results,unconfirmed)=>{
      const saved=results.filter(result=>result.ok);
      onSaved(saved.map(result=>result.submission_id));
      const review=results.filter(result=>!result.ok&&result.code!=="commit_unconfirmed").length;
      setSummary(`${saved.length} updated · ${review} need review · ${unconfirmed} unconfirmed`);
    },
  });
  const eligible=rows.filter(row=>{
    const current=row.customer_status as keyof typeof WORK_STATUS_TRANSITIONS;
    const transitions=WORK_STATUS_TRANSITIONS[current] as readonly string[]|undefined;
    return row.revision<100&&current!=="completed"&&Boolean(transitions)&&
      (!status||status===current||transitions!.includes(status))&&
      Boolean((status&&status!==current)||(stage&&stage!==row.internal_status));
  });
  const busy=disabled||batch.running||batch.recoverable.length>0;
  if(!rows.length&&!batch.running&&!batch.recoverable.length&&!summary)return null;
  return <div className="jill-inbox__selection-bar" role="group" aria-label="Bulk edit requests">
    <label>Status <select value={status} disabled={busy} onChange={event=>setStatus(event.target.value)}>
      <option value="">Leave unchanged</option>
      {Object.keys(WORK_STATUS_TRANSITIONS).filter(value=>value!=="completed").map(value=>
        <option key={value} value={value}>{customerStatusLabel(value)}</option>)}
    </select></label>
    <label>Internal stage <select value={stage} disabled={busy} onChange={event=>setStage(event.target.value)}>
      <option value="">Leave unchanged</option>
      {WORK_INTERNAL_STAGES.map(value=><option key={value} value={value}>{internalStatusLabel(value)}</option>)}
    </select></label>
    <button type="button" disabled={busy||!eligible.length} onClick={()=>{
      setSummary("");
      batch.start(eligible.map(row=>({
        kind:"status",submission_id:row.submission_id,operation_id:"jill:hq:status:"+crypto.randomUUID(),
        expected_revision:String(row.revision),current_status:row.customer_status,
        customer_status:status||row.customer_status,internal_status:stage||row.internal_status,
        public_note:"",internal_note:"",handoff_reference:"",
      })));
    }}>Update {eligible.length} selected</button>
    {rows.length>eligible.length&&(status||stage)&&<span>{rows.length-eligible.length} skipped</span>}
    {batch.running&&<span role="status">Updating selected requests…</span>}
    {summary&&<span role="status">{summary}</span>}
    {batch.recoverable.length>0&&<button type="button" disabled={batch.running}
      onClick={()=>batch.start(batch.recoverable)}>Retry original updates ({batch.recoverable.length})</button>}
  </div>;
}
