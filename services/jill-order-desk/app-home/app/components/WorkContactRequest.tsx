import {Link} from "react-router";
import {dateLabel,requestShortId} from "../../../inbox-display.mjs";
import {contactClaimLabel,contactReasonLabel,contactStatusLabel,contactTicketPath,type ContactTicket}
  from "../work-contact-navigation";
import {WorkContactStatusActions} from "./WorkContactStatusActions";
import {WorkRequestDetailLayout} from "./WorkRequestDetailLayout";

export function WorkContactRequest({data}:{data:ContactTicket}){
  const ticket=data.ok===true&&data.code==="ready"?data.detail:null;
  const submitted=ticket?new Date(ticket.created_at_ms).toISOString():"";
  const updated=ticket?new Date(ticket.updated_at_ms).toISOString():"";
  const extras=Object.entries(ticket?.details??{}).filter(([,value])=>value);
  return <WorkRequestDetailLayout management={data.can_change_status===true}>
    {!ticket?<div className="jill-request__empty" role="status">
      <h2>Request unavailable</h2>
      <p>This private Contact Us ticket is unavailable or not authorized.</p>
    </div>:<>
      <header className="jill-request__header">
        <div className="jill-request__heading">
          <div>
            <h2>Request #{requestShortId(ticket.ticket_id)}</h2>
            <p>Submitted {dateLabel(submitted,{includeTime:true})}</p>
          </div>
          <span className="jill-workspace__badge" data-status={ticket.status}>{contactStatusLabel(ticket.status)}</span>
        </div>
        {data.can_post_message===true&&<div className="jill-request__links">
          <Link className="jill-button" to={contactTicketPath(ticket.ticket_id,"messages")}>Open in Messages →</Link>
        </div>}
      </header>
      <div className="jill-request__highlights">
        <div><span>Type</span><strong>Contact Us</strong></div>
        <div><span>Reason</span><strong>{contactReasonLabel(ticket.reason)}</strong></div>
        <div><span>Account</span><strong>{contactClaimLabel({customer_owner_verified:ticket.owner_customer_verified})}</strong></div>
        <div><span>Preferred contact</span><strong>{ticket.preferred_contact}</strong></div>
      </div>
      <div className="jill-request__grid">
        <section className="jill-request__panel" aria-labelledby="contact-request-title">
          <h3 id="contact-request-title">Original request</h3>
          <p className="jill-request__contact-message">{ticket.message}</p>
          {extras.length>0&&<dl className="jill-request__data">{extras.map(([field,value])=>
            <div key={field}><dt>{field.replaceAll("_"," ")}</dt><dd>{value}</dd></div>)}</dl>}
        </section>
        <div className="jill-request__side">
          <section className="jill-request__panel">
            <h3>Customer details</h3>
            <dl className="jill-request__data">
              <div><dt>Name</dt><dd>{ticket.name}</dd></div>
              <div><dt>Email</dt><dd>{ticket.email}</dd></div>
              {ticket.phone&&<div><dt>Phone</dt><dd>{ticket.phone}</dd></div>}
            </dl>
          </section>
          <section className="jill-request__panel">
            <h3>Request activity</h3>
            <ol className="jill-request__activity" role="list">
              <li><strong>Received</strong><time dateTime={submitted}>{dateLabel(submitted,{includeTime:true})}</time></li>
              {submitted!==updated&&<li><strong>Last update</strong><time dateTime={updated}>{dateLabel(updated,{includeTime:true})}</time></li>}
            </ol>
          </section>
          {data.can_change_status===true&&<section className="jill-request__panel">
            <h3>Request management</h3><WorkContactStatusActions key={ticket.ticket_id} ticket={ticket}/>
          </section>}
        </div>
      </div>
    </>}
  </WorkRequestDetailLayout>;
}
