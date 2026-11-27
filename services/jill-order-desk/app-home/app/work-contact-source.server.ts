import {type LoaderFunctionArgs} from "react-router";
import {workShopify} from "./shopify.server";
import {authenticateWorkAdminOnce} from "../../work-admin-auth-once.mjs";
import {readWorkContactTicketDetail} from "../../work-contact-ticket-detail.mjs";
import {readWorkContactTicketInbox} from "../../work-contact-ticket-inbox.mjs";
import {type ContactSource} from "./work-contact-navigation";

export function workContactUnifiedEnabled(env:LoaderFunctionArgs["context"]["cloudflare"]["env"]){
  return env.JILL_WORK_HOST_STAGE==="canary"&&env.JILL_WORK_CONTACT_INBOX_ENABLED==="true"&&
    env.JILL_WORK_HQ_CONTACT_UNIFIED_ENABLED==="true";
}

export async function loadUnifiedContactSource({request,context}:LoaderFunctionArgs,messagesOnly=false,summary=false){
  const env=context.cloudflare.env;
  if(!workContactUnifiedEnabled(env))return null;
  const value=summary?null:new URL(request.url).searchParams.get("contact_page");
  const page=value&&/^[0-9]{1,4}$/.test(value)?Number(value):0;
  const response=await readWorkContactTicketInbox({
    request,enabled:true,includeOwnership:true,messagesOnly,page,summary,
    messagesEnabled:env.JILL_WORK_CONTACT_MESSAGES_ENABLED==="true",
    db:env.JILL_ORDER_DESK_WORK_DB,
    authenticate:{admin:()=>authenticateWorkAdminOnce({
      scope:context.cloudflare,
      authenticate:()=>workShopify(env).authenticate.admin(request),
    })},
  });
  if(response.status===403)return null;
  return await response.json() as ContactSource;
}

export async function loadContactTicket({request,params,context}:LoaderFunctionArgs,
 requireMessagingEligibility=false){
 const env=context.cloudflare.env;
 return readWorkContactTicketDetail({
  request,ticketId:params.ticketId,requireMessagingEligibility,
  enabled:env.JILL_WORK_CONTACT_INBOX_ENABLED==="true",
  statusControlsEnabled:env.JILL_WORK_CONTACT_STATUS_ENABLED==="true",
  messageControlsEnabled:env.JILL_WORK_CONTACT_MESSAGES_ENABLED==="true",
  customerRepliesEnabled:env.JILL_WORK_CONTACT_CUSTOMER_REPLIES_ENABLED==="true",
  db:env.JILL_ORDER_DESK_WORK_DB,
  authenticate:{admin:()=>authenticateWorkAdminOnce({
   scope:context.cloudflare,
   authenticate:()=>workShopify(env).authenticate.admin(request),
  })},
 });
}
