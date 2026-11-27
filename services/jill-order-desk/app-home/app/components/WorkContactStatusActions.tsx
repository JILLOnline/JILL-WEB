import {useRef} from "react";
import {useFetcher} from "react-router";
import {contactTicketPath,type ContactDetail} from "../work-contact-navigation";

type StatusOp={ticket_id:string;operation_id:string;expected_revision:number;
 expected_status:string;next_status:string};
const NEXT:Record<string,string[]>={
 received:["reviewing","waiting_customer","resolved"],
 reviewing:["waiting_customer","resolved"],
 waiting_customer:["reviewing","resolved"],
 resolved:["reviewing"],
};
const LABEL:Record<string,string>={
 reviewing:"Under review",waiting_customer:"Waiting for customer",
 resolved:"Resolved",
};

export function WorkContactStatusActions({ticket}:{ticket:ContactDetail}){
 const fetcher=useFetcher<{ok:boolean}>();
 const pending=useRef<StatusOp|null>(null);
 const busy=fetcher.state!=="idle";
 const sendStatus=(next:string)=>{
  if(busy)return;
  const current=pending.current;
  if(current&&(current.expected_revision!==ticket.revision||
    current.next_status!==next))return;
  const op:StatusOp=current||{
   ticket_id:ticket.ticket_id,
   operation_id:"jill:work:contact:status:"+crypto.randomUUID(),
   expected_revision:ticket.revision,
   expected_status:ticket.status,
   next_status:next,
  };
  pending.current=op;
  fetcher.submit(op,{method:"post",encType:"application/json",action:contactTicketPath(ticket.ticket_id)});
 };

 if(pending.current&&ticket.revision>pending.current.expected_revision)pending.current=null;
 return <div className="jill-request__links">
   {NEXT[ticket.status]?.map(next=><button type="button" key={next}
     disabled={busy||Boolean(pending.current&&pending.current.next_status!==next)}
     onClick={()=>sendStatus(next)}>{busy?"Saving…":LABEL[next]}</button>)}
   {fetcher.data?.ok===true&&<p role="status">Status updated.</p>}
   {fetcher.data?.ok===false&&<p role="alert">Status could not be verified. Retry or refresh.</p>}
 </div>;
}
