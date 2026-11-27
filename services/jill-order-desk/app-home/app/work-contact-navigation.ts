import {type MessageOrganizationState} from "./components/WorkMessageOrganization";

export type ContactRow={
  kind:"contact";ticket_id:string;reason:string;status:string;
  revision:number;created_at_ms:number;updated_at_ms:number;
  customer_reply_enabled:boolean;customer_owner_verified:boolean;
};
export type ContactCounts={active:number;received:number;reviewing:number};
export type ContactSource={state:string;records?:ContactRow[];has_more?:boolean;page?:number;counts?:ContactCounts};
export type ContactMessage={sequence:number;author:string;message:string;created_at:string};
export type ContactDetail={
  ticket_id:string;name:string;email:string;phone:string;reason:string;message:string;
  preferred_contact:string;status:string;revision:number;owner_customer_verified:boolean;
  created_at_ms:number;updated_at_ms:number;details:Record<string,string>;
};
export type ContactTicket={
  ok:boolean;code:string;detail?:ContactDetail;can_change_status?:boolean;
  can_post_message?:boolean;messages?:ContactMessage[];customerReplies?:ContactMessage[];
  messageOrganization?:{state:"ready";states:MessageOrganizationState[]}|{state:"unavailable"};
};

export function matchesContactWorkFilter(row:ContactRow,filter:string){
  if(row.status==="resolved")return false;
  switch(filter){
    case "new":return row.status==="received";
    case "review":return row.status==="reviewing";
    case "attention":return row.status==="received"||row.status==="reviewing";
    case "quote":case "upcoming":return false;
    default:return true;
  }
}

export const WORK_REQUEST_TYPES=[
  ["all","All types"],["event","Event"],["custom_order","Custom Order"],["contact","Contact Us"],
] as const;

export function contactTicketPath(ticketId:string, section?:"requests"|"messages"){
  if(section==="messages")return "/app/messages?"+new URLSearchParams({contact_ticket_id:ticketId});
  return (section?"/app/requests/contact/":"/app/contacts/")+encodeURIComponent(ticketId);
}

export function workNotificationPath(event:{submission_id:string;request_type:string;kind:string},unifiedContact=true){
  if(event.request_type==="contact")
    return contactTicketPath(event.submission_id,unifiedContact?
      event.kind==="contact_reply"?"messages":"requests":undefined);
  return event.kind==="customer_reply"?
    "/app/messages?"+new URLSearchParams({submission_id:event.submission_id}):
    "/app/requests/"+encodeURIComponent(event.submission_id);
}

const CONTACT_REASONS:Record<string,string>={
  existing:"Existing order",shipping:"Shipping",product:"Product question",
  custom:"Custom request",pickup:"Pickup",business:"Business inquiry",website:"Website",other:"Other",
};
export const CONTACT_REQUEST_STATUSES=[
  ["received","Received"],["reviewing","Under review"],
  ["waiting_customer","Waiting on customer"],["resolved","Resolved"],
] as const;
export const contactReasonLabel=(reason:string)=>CONTACT_REASONS[reason]??reason;
export const contactStatusLabel=(status:string)=>CONTACT_REQUEST_STATUSES.find(([id])=>id===status)?.[1]??status;
export const contactClaimLabel=(row:{customer_owner_verified:boolean})=>row.customer_owner_verified?
  "My JILL account verified":"Waiting for account claim";

export function matchesContactSearch(row:ContactRow,query:string){
  const q=query.trim().toLowerCase();
  return [row.ticket_id,contactReasonLabel(row.reason),contactStatusLabel(row.status),contactClaimLabel(row)]
    .some(value=>value.toLowerCase().includes(q));
}
