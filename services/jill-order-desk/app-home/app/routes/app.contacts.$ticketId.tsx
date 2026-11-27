import {useLoaderData,type LoaderFunctionArgs,type ActionFunctionArgs} from "react-router";
import {workShopify} from "../shopify.server";
import {authenticateWorkAdminOnce} from "../../../work-admin-auth-once.mjs";
import {loadContactTicket} from "../work-contact-source.server";
import {handleWorkContactStatusChange} from "../../../work-contact-status-change.mjs";
import {WorkContactRequest} from "../components/WorkContactRequest";
import {type ContactTicket} from "../work-contact-navigation";

export const loader=(args:LoaderFunctionArgs)=>loadContactTicket(args);
export async function action({request,context}:ActionFunctionArgs){
 const env=context.cloudflare.env;
 return handleWorkContactStatusChange({
  request,enabled:env.JILL_WORK_CONTACT_STATUS_ENABLED==="true"&&
    env.JILL_WORK_CONTACT_INBOX_ENABLED==="true",
  db:env.JILL_ORDER_DESK_WORK_DB,
  authenticate:{admin:()=>authenticateWorkAdminOnce({
   scope:context.cloudflare,
   authenticate:()=>workShopify(env).authenticate.admin(request),
  })},
 });
}

export default function ContactTicketDetail(){
 const data=useLoaderData<typeof loader>() as ContactTicket;
 return <WorkContactRequest data={data}/>;
}
