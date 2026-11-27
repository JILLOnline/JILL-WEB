import {useEffect,useRef,useState} from "react";

type Operation={operation_id:string};
type BatchResult<T extends Operation>={results?:T[]};

// Keep the original operation IDs, including commands that have yet to run.
// An unconfirmed chunk can be replayed without rebuilding the selection.
export function useWorkManagementBatch<Command extends Operation,Result extends Operation>({
  state,data,send,shouldRetry,onFinished,batchSize=50,
}:{
  state:string;data:BatchResult<Result>|undefined;send:(commands:Command[])=>void;
  shouldRetry:(result:Result)=>boolean;onFinished:(results:Result[],unconfirmed:number)=>void;
  batchSize?:number;
}){
  const [running,setRunning]=useState(false);
  const [recoverable,setRecoverable]=useState<Command[]>([]);
  const flight=useRef<{queue:Command[];recoverable:Command[];results:Result[]}|null>(null);
  const lastResponse=useRef<BatchResult<Result>|undefined>(undefined);
  const start=(commands:Command[])=>{
    if(flight.current||!commands.length||state!=="idle")return;
    flight.current={queue:commands,recoverable:[],results:[]};
    lastResponse.current=data;
    setRecoverable([]);
    setRunning(true);
    send(commands.slice(0,batchSize));
  };
  useEffect(()=>{
    const current=flight.current;
    if(!current||state!=="idle"||!data||data===lastResponse.current)return;
    lastResponse.current=data;
    const batch=current.queue.slice(0,batchSize);
    const later=current.queue.slice(batchSize);
    const results=data.results;
    const byId=new Map(results?.map(result=>[result.operation_id,result]));
    // Stop dispatch if the server declines the envelope or omits receipts.
    // Include both undispatched work and uncertain commits in the retry set.
    if(!results||results.length!==batch.length||batch.some(command=>!byId.has(command.operation_id))){
      current.recoverable.push(...current.queue);
    }else{
      current.results.push(...results);
      current.recoverable.push(...batch.filter(command=>shouldRetry(byId.get(command.operation_id)!)));
      current.queue=later;
      if(later.length){send(later.slice(0,batchSize));return;}
    }
    flight.current=null;
    setRunning(false);
    setRecoverable(current.recoverable);
    onFinished(current.results,current.recoverable.length);
  },[state,data,send,shouldRetry,onFinished,batchSize]);
  return {running,recoverable,start};
}
