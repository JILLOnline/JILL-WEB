// JILL HQ WORK Contact Us inbox. Owner access is checked before ticket reads.
import {Link,useLoaderData,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {authenticateWorkAdminOnce}
 from "../../../work-admin-auth-once.mjs";
import {readWorkContactTicketInbox}
 from "../../../work-contact-ticket-inbox.mjs";

type ContactRow={
 kind:"contact";ticket_id:string;reason:string;status:string;
 revision:number;created_at_ms:number;updated_at_ms:number;
 customer_reply_enabled:false;customer_owner_verified:false;
};
type Data={state:string;code:string;kind:"contact";
 records?:ContactRow[];has_more?:boolean;messagingEnabled?:boolean};

export async function loader({request,context}:LoaderFunctionArgs){
 const env=context.cloudflare.env;
 const response=await readWorkContactTicketInbox({
  request,enabled:env.JILL_WORK_CONTACT_INBOX_ENABLED==="true",
  db:env.JILL_ORDER_DESK_WORK_DB,
  authenticate:{admin:()=>authenticateWorkAdminOnce({
   scope:context.cloudflare,
   authenticate:()=>workShopify(env).authenticate.admin(request),
  })},
 });
 const model=await response.json() as Data;
 return Response.json({...model,messagingEnabled:response.ok&&
  env.JILL_WORK_CONTACT_MESSAGES_ENABLED==="true"},
  {status:response.status,headers:response.headers});
}
export default function WorkContactRequests(){
 const data=useLoaderData<typeof loader>() as Data;
 const ready=data.state==="verified"&&data.code==="ready";
 const rows=ready?data.records||[]:[];
 return <s-page heading="JILL HQ — WORK / Contact Us" inlineSize="large">
  <s-section>
   <main aria-label="Verified Contact Us tickets">
    <h2>Contact Us inbox</h2>
    {!ready?<p role="status">{data.code==="not_connected"?
      "Contact Us tickets are disabled in this WORK release.":
      data.code==="access_denied"?"Only an authorized WORK owner can open these tickets.":
      "The Contact Us ticket source is temporarily unavailable."}</p>:<>
       <p role="status">
        {rows.length} verified Contact Us {rows.length===1?"ticket":"tickets"}
        {data.has_more?" · Additional records require paging":""}
       </p>
       {rows.length===0?<p>No verified tickets in the WORK source.</p>:
        <table>
         <thead><tr>
          <th scope="col">Ticket</th>
          <th scope="col">Reason</th>
          <th scope="col">Status</th>
          <th scope="col">Last update</th>
         </tr></thead>
         <tbody>{rows.map(item=><tr key={item.ticket_id}>
          <td><Link to={"/app/contacts/"+encodeURIComponent(item.ticket_id)}>{item.ticket_id}</Link></td>
          <td>{item.reason}</td>
          <td>{item.status}</td>
          <td>{new Date(item.updated_at_ms).toLocaleString()}</td>
         </tr>)}</tbody>
        </table>}
       {data.messagingEnabled&&<p>Open a ticket to check whether you can reply in My JILL.</p>}
     </>}
   </main>
  </s-section>
 </s-page>;
}
