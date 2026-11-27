import {useEffect,useRef} from "react";
import {useFetcher} from "react-router";
import type {WorkOrderDetailsContent} from "./WorkOriginalRequestDetails";

type DetailModel=NonNullable<Parameters<typeof WorkOrderDetailsContent>[0]["model"]>;

export function useWorkRequestIdentity(submissionId:string|null){
  const {data,load,state}=useFetcher<DetailModel>();
  const requested=useRef<string|null>(null);
  useEffect(()=>{
    if(!submissionId){requested.current=null;return;}
    if(requested.current===submissionId)return;
    requested.current=submissionId;
    load("/app/requests/"+encodeURIComponent(submissionId));
  },[submissionId,load]);
  const detail=submissionId&&data?.state==="ready"&&
    data.detail?.submission_id===submissionId?data.detail:null;
  return {detail,loading:state!=="idle"};
}

export function workRequestedItems(detail:DetailModel["detail"]){
  if(detail?.request_type==="event")return "Event request";
  return detail?.items.filter(item=>item.title).map(item=>item.title).join(", ")||null;
}
