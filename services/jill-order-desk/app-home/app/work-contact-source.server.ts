import {type ActionFunctionArgs,type LoaderFunctionArgs} from "react-router";
import {workShopify} from "./shopify.server";
import {authenticateWorkAdminOnce} from "../../work-admin-auth-once.mjs";
import {projectWorkContactMessageOrganizationSource,readWorkContactTicketDetail} from "../../work-contact-ticket-detail.mjs";
import {readWorkContactTicketInbox} from "../../work-contact-ticket-inbox.mjs";
import {handleWorkArchiveWrite,readWorkRequestManagementState} from "../../work-request-archive-store.mjs";
import {type ContactSource,type ContactTicket} from "./work-contact-navigation";
import {type MessageOrganizationState} from "./components/WorkMessageOrganization";

type ContactEnv=LoaderFunctionArgs["context"]["cloudflare"]["env"] & {
  JILL_WORK_HQ_CONTACT_MESSAGE_ARCHIVE_ENABLED?:string;
};
function contactMessageOrganizationEnabled(env:ContactEnv){
  return workContactUnifiedEnabled(env)&&env.JILL_WORK_CONTACT_MESSAGES_ENABLED==="true"&&
    env.JILL_WORK_HQ_CONTACT_MESSAGE_ARCHIVE_ENABLED==="true";
}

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

async function readContactTicket({request,params,context}:LoaderFunctionArgs,
 requireMessagingEligibility:boolean){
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

export async function loadContactTicket(args:LoaderFunctionArgs,requireMessagingEligibility=false){
 const response=await readContactTicket(args,requireMessagingEligibility);
 const env=args.context.cloudflare.env as ContactEnv;
 if(!requireMessagingEligibility||!response.ok||!contactMessageOrganizationEnabled(env))return response;
 const ticket=await response.json() as ContactTicket;
 let messageOrganization:ContactTicket["messageOrganization"]={state:"unavailable"};
 try{
  const ids=[...projectWorkContactMessageOrganizationSource(ticket).keys()];
  const states:MessageOrganizationState[]=[];
  for(let i=0;i<ids.length;i+=50)states.push(...await readWorkRequestManagementState({
    db:env.JILL_ORDER_DESK_WORK_DB,contactMessage:true,submissionIds:ids.slice(i,i+50),
  }));
  messageOrganization={state:"ready",states};
 }catch{/* Canonical history remains visible during placement read failure. */}
 return Response.json({...ticket,messageOrganization},{status:response.status,headers:response.headers});
}

export function manageContactMessage({request,params,context}:ActionFunctionArgs){
 const env=context.cloudflare.env as ContactEnv;
 const authenticate={admin:async()=>{
  const result=await authenticateWorkAdminOnce({
   scope:context.cloudflare,
   authenticate:()=>workShopify(env).authenticate.admin(request),
  });
  if(!result||typeof result!=="object"||!("session" in result))throw Error("contact_admin_unavailable");
  return {session:result.session};
 }};
 return handleWorkArchiveWrite({
  request,authenticate,db:env.JILL_ORDER_DESK_WORK_DB,
  enabled:contactMessageOrganizationEnabled(env),contactMessage:true,messageParent:params.ticketId,
  readMessageSources:async()=>{
   const response=await readWorkContactTicketDetail({
    request:new Request(request.url,{method:"GET"}),ticketId:params.ticketId,enabled:true,
    authenticate,db:env.JILL_ORDER_DESK_WORK_DB,requireMessagingEligibility:true,
    messageControlsEnabled:true,customerRepliesEnabled:env.JILL_WORK_CONTACT_CUSTOMER_REPLIES_ENABLED==="true",
   });
   if(response.status===404)return new Map();
   if(!response.ok)throw Error("contact_message_source_unavailable");
   return projectWorkContactMessageOrganizationSource(await response.json());
  },
 });
}
