import {Link,useRevalidator} from "react-router";
import {dateLabel,requestShortId} from "../../../inbox-display.mjs";
import {contactReasonLabel,contactStatusLabel,contactTicketPath,type ContactTicket,type ContactDetail}
  from "../work-contact-navigation";
import {WorkMessageTimeline} from "./WorkMessageTimeline";
import {WorkMessageOrganization} from "./WorkMessageOrganization";
import {WorkContactReply} from "./WorkContactReply";

export function WorkContactConversation({data,ticket}:{data:ContactTicket;ticket:ContactDetail}){
  const revalidator=useRevalidator();
  const items=[...(data.messages??[]),...(data.customerReplies??[])].sort((a,b)=>
    Date.parse(a.created_at)-Date.parse(b.created_at)||a.author.localeCompare(b.author)||a.sequence-b.sequence)
    .map(item=>({id:item.author+":"+item.sequence,author:item.author,text:item.message,at:item.created_at}));
  return <>
    <header className="jill-messages__conversation-head">
      <span className="jill-messages__avatar" aria-hidden="true">
        {ticket.name.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0).toUpperCase()).join("")||"CU"}
      </span>
      <div><h3>#{requestShortId(ticket.ticket_id)} · {ticket.name}</h3>
        <p>Contact Us · {contactReasonLabel(ticket.reason)}</p></div>
      <span className="jill-workspace__badge" data-status={ticket.status}>{contactStatusLabel(ticket.status)}</span>
    </header>
    <div className="jill-messages__conversation-tools">
      <button type="button" disabled={revalidator.state!=="idle"} onClick={()=>revalidator.revalidate()}>
        {revalidator.state==="idle"?"Refresh conversation":"Verifying…"}
      </button>
    </div>
    {data.messageOrganization?.state==="ready"?
      <WorkMessageOrganization key={ticket.ticket_id} items={items} name={ticket.name}
        kind="contact" submissionId={ticket.ticket_id} threadRevision={ticket.revision}
        states={data.messageOrganization.states} onChanged={()=>revalidator.revalidate()}/>:
      <>
        {data.messageOrganization?.state==="unavailable"&&
          <p role="status">Message folders could not be loaded. Showing the verified conversation.</p>}
        <WorkMessageTimeline items={items} name={ticket.name}/>
      </>}
    <WorkContactReply key={ticket.ticket_id} data={data} ticket={ticket}/>
  </>;
}

export function WorkContactConversationContext({ticket}:{ticket:ContactDetail}){
  const submitted=new Date(ticket.created_at_ms).toISOString();
  return <>
    <section className="jill-messages__context-card">
      <h3>Customer details</h3><dl>
        <div><dt>Name</dt><dd>{ticket.name}</dd></div>
        <div><dt>Email</dt><dd>{ticket.email}</dd></div>
        {ticket.phone&&<div><dt>Phone</dt><dd>{ticket.phone}</dd></div>}
      </dl>
    </section>
    <section className="jill-messages__context-card">
      <h3>Request summary</h3>
      <dl><div><dt>Type</dt><dd>Contact Us</dd></div>
      <div><dt>Reason</dt><dd>{contactReasonLabel(ticket.reason)}</dd></div>
      <div><dt>Account</dt><dd>My JILL account verified</dd></div></dl>
    </section>
    <section className="jill-messages__context-card">
      <h3>Request actions</h3>
      <Link className="jill-button jill-button--quiet" to={contactTicketPath(ticket.ticket_id,"requests")}>Open request →</Link>
    </section>
    <section className="jill-messages__context-card">
      <h3>Activity timeline</h3>
      <ol className="jill-messages__activity"><li><strong>Request submitted</strong>
        <time dateTime={submitted}>{dateLabel(submitted,{includeTime:true})}</time></li></ol>
    </section>
  </>;
}
