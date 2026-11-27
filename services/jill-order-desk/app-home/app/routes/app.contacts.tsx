// JILL HQ WORK — isolated Contact Us inbox candidate. SOURCE ONLY.
// The WORK feature flag is OFF in all currently released manifests; no D1
// migration, Shopify-native form rerouting or My JILL contact read is live.
import {useEffect,useState} from "react";
import {Link,useFetcher,useLoaderData,type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {authenticateWorkAdminOnce}
 from "../../../work-admin-auth-once.mjs";
import {readWorkContactTicketInbox}
 from "../../../work-contact-ticket-inbox.mjs";
import {canChangeWorkContactStatus,handleWorkContactStatusChange} from "../../../work-contact-status-change.mjs";
import "../styles/inbox.css";

type ContactRow={
 kind:"contact";ticket_id:string;reason:string;status:string;
 revision:number;created_at_ms:number;updated_at_ms:number;
 customer_reply_enabled:false;customer_owner_verified:false;
};
type Data={state:string;code:string;kind:"contact";
 records?:ContactRow[];has_more?:boolean;status_enabled?:boolean};
type StatusCommand={ticket_id:string;operation_id:string;expected_revision:number;
 expected_status:string;next_status:string};
type StatusResult={results?:{ok:boolean;code:string;ticket_id:string;operation_id:string}[]};

export async function loader({request,context}:LoaderFunctionArgs){
 const env=context.cloudflare.env;
 const result=await readWorkContactTicketInbox({
  request,enabled:env.JILL_WORK_CONTACT_INBOX_ENABLED==="true",
  db:env.JILL_ORDER_DESK_WORK_DB,
  authenticate:{admin:()=>authenticateWorkAdminOnce({
   scope:context.cloudflare,
   authenticate:()=>workShopify(env).authenticate.admin(request),
  })},
 });
 if(!result.ok||env.JILL_WORK_CONTACT_STATUS_ENABLED!=="true")return result;
 const model=await result.json() as Data;
 return Response.json({...model,status_enabled:true},{
  status:result.status,headers:result.headers,
 });
}
export async function action({request,context}:ActionFunctionArgs){
 const env=context.cloudflare.env;
 return handleWorkContactStatusChange({
  request,bulk:true,enabled:env.JILL_WORK_CONTACT_STATUS_ENABLED==="true"&&
    env.JILL_WORK_CONTACT_INBOX_ENABLED==="true",
  db:env.JILL_ORDER_DESK_WORK_DB,
  authenticate:{admin:()=>authenticateWorkAdminOnce({
   scope:context.cloudflare,
   authenticate:()=>workShopify(env).authenticate.admin(request),
  })},
 });
}
export default function WorkContactRequests(){
 const data=useLoaderData<typeof loader>() as Data;
 const ready=data.state==="verified"&&data.code==="ready";
 const rows=ready?data.records||[]:[];
 const fetcher=useFetcher<StatusResult>();
 const [selected,setSelected]=useState<string[]>([]);
 const [pending,setPending]=useState<StatusCommand[]>([]);
 const [target,setTarget]=useState("reviewing");
 const [receipt,setReceipt]=useState<StatusResult>();
 const active=rows.filter(row=>selected.includes(row.ticket_id));
 const eligible=active.filter(row=>row.revision<100&&canChangeWorkContactStatus(row.status,target));
 const busy=fetcher.state!=="idle";
 const submit=(commands:StatusCommand[])=>{
  setPending(commands);
  fetcher.submit(commands,{method:"POST",encType:"application/json"});
 };
 useEffect(()=>{
  if(fetcher.state!=="idle"||!fetcher.data||fetcher.data===receipt)return;
  const result=fetcher.data;
  setReceipt(result);
  if(!result.results)return;
  const retry=new Set(result.results.filter(row=>row.code==="source_unavailable").map(row=>row.operation_id));
  setPending(previous=>previous.filter(command=>retry.has(command.operation_id)));
  const saved=new Set(result.results.filter(row=>row.ok).map(row=>row.ticket_id));
  setSelected(previous=>previous.filter(id=>!saved.has(id)));
 },[fetcher.data,fetcher.state,receipt]);
 return <s-page heading="JILL HQ — WORK / Contact Us" inlineSize="large">
  <s-section>
   <main aria-label="Verified Contact Us tickets">
    <h2>Contact Us inbox</h2>
    <p>Customer questions and Custom Order Requests use separate verified
       source records until the unified ticket bridge is certified.</p>
    {!ready?<p role="status">
       Contact Us ticket source is not connected or not authorized.
       Shopify's existing Contact Us form remains available;
       no ticket history or customer messages are assumed missing.
     </p>:<>
       <p role="status">
        {rows.length} verified Contact Us {rows.length===1?"ticket":"tickets"}
        {data.has_more?" · Additional records require paging":""}
       </p>
       {data.status_enabled&&rows.length>0&&<div className="jill-inbox__selection-bar">
        <span>{active.length} selected on this page</span>
        <button type="button" disabled={busy||pending.length>0}
          onClick={()=>setSelected(active.length===rows.length?[]:rows.map(row=>row.ticket_id))}>
          {active.length===rows.length?"Clear selection":"Select this page"}
        </button>
        <label>Status <select value={target} disabled={busy||pending.length>0}
          onChange={event=>setTarget(event.target.value)}>
          <option value="reviewing">Under review</option>
          <option value="waiting_customer">Waiting for customer</option>
          <option value="resolved">Resolved</option>
        </select></label>
        <button type="button" disabled={busy||pending.length>0||!eligible.length}
          onClick={()=>submit(eligible.map(row=>({ticket_id:row.ticket_id,
            operation_id:"jill:work:contact:status:"+crypto.randomUUID(),
            expected_revision:row.revision,expected_status:row.status,next_status:target})))}>
          Update status ({eligible.length})
        </button>
        {pending.length>0&&<button type="button" disabled={busy}
          onClick={()=>submit(pending)}>Retry original updates ({pending.length})</button>}
       </div>}
       {receipt&&<p role="status">{receipt.results
        ?`${receipt.results.filter(row=>row.ok).length} updated of ${receipt.results.length}. ${receipt.results.filter(row=>!row.ok).length} need attention.`
        :"Contact updates could not be confirmed. Retry the original updates."}</p>}
       {rows.length===0?<p>No verified tickets in the WORK source.</p>:
        <table className="jill-contact-inbox__table">
         <thead><tr>
          {data.status_enabled&&<th scope="col">Select</th>}
          <th scope="col">Ticket</th>
          <th scope="col">Reason</th>
          <th scope="col">Status</th>
          <th scope="col">Last update</th>
         </tr></thead>
         <tbody>{rows.map(item=><tr key={item.ticket_id}>
          {data.status_enabled&&<td><input type="checkbox" aria-label={"Select "+item.ticket_id}
           disabled={busy||pending.length>0} checked={selected.includes(item.ticket_id)}
           onChange={event=>{const checked=event.target.checked;setSelected(previous=>checked
            ?[...previous,item.ticket_id]:previous.filter(id=>id!==item.ticket_id));}}/></td>}
          <td><Link to={"/app/contacts/"+encodeURIComponent(item.ticket_id)}>{item.ticket_id}</Link></td>
          <td>{item.reason}</td>
          <td>{item.status}</td>
          <td>{new Date(item.updated_at_ms).toLocaleString()}</td>
         </tr>)}</tbody>
        </table>}
       <p>Replies, unread indicators and customer account ownership are
          not yet authorized for Contact Us tickets.</p>
     </>}
   </main>
  </s-section>
 </s-page>;
}
