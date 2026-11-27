import {redirect,type LoaderFunctionArgs} from "react-router";
import {manageContactMessage,workContactUnifiedEnabled} from "../work-contact-source.server";
import {contactTicketPath} from "../work-contact-navigation";

export const action=manageContactMessage;

export function loader(args:LoaderFunctionArgs){
  if(!workContactUnifiedEnabled(args.context.cloudflare.env)||!args.params.ticketId)
    throw new Response("Not found",{status:404});
  return redirect(contactTicketPath(args.params.ticketId,"messages"));
}
