import {redirect,type LoaderFunctionArgs} from "react-router";
import {workContactUnifiedEnabled} from "../work-contact-source.server";
import {contactTicketPath} from "../work-contact-navigation";

export function loader(args:LoaderFunctionArgs){
  if(!workContactUnifiedEnabled(args.context.cloudflare.env)||!args.params.ticketId)
    throw new Response("Not found",{status:404});
  return redirect(contactTicketPath(args.params.ticketId,"messages"));
}
