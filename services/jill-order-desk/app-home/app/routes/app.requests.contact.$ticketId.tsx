import {type LoaderFunctionArgs} from "react-router";
import {loadContactTicket,workContactUnifiedEnabled} from "../work-contact-source.server";
import ContactTicketDetail from "./app.contacts.$ticketId";

export function loader(args:LoaderFunctionArgs){
  if(!workContactUnifiedEnabled(args.context.cloudflare.env))throw new Response("Not found",{status:404});
  return loadContactTicket(args);
}

export default function ContactDetail(){
  return <ContactTicketDetail/>;
}
