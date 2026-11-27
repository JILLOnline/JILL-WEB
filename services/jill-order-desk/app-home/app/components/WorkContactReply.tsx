import {useEffect,useRef,useState} from "react";
import {useFetcher,useRevalidator} from "react-router";
import {useWorkNotifications} from "./WorkNotifications";
import {contactTicketPath,type ContactTicket,type ContactDetail} from "../work-contact-navigation";
import {verifyWorkContactMessageReadback} from "../../../work-contact-message-readback-policy.mjs";

type UpdateData={ok:boolean;code:string;ticket_id?:string;operation_id?:string;sequence?:number};
export function WorkContactReply({data,ticket}:{data:ContactTicket;ticket:ContactDetail}){
 const {feed,markRead}=useWorkNotifications();
 const acknowledgedReplies=useRef("");
 useEffect(()=>{
  if(!ticket||!feed)return;
  const sequences=new Set(data.customerReplies?.map(item=>item.sequence));
  const keys=feed.events.filter(event=>!event.read&&event.kind==="contact_reply"&&
    event.submission_id===ticket.ticket_id&&sequences.has(event.revision)).map(event=>event.event_key);
  const batch=keys.join("|");
  if(!batch||batch===acknowledgedReplies.current)return;
  acknowledgedReplies.current=batch;
  markRead(keys);
 },[ticket,feed,data.customerReplies,markRead]);
 const messageFetcher=useFetcher<UpdateData>();
 const revalidator=useRevalidator();
 const [messageDraft,setMessageDraft]=useState("");
 const messageOp=useRef<{operation_id:string;message:string}|null>(null);
 const processedAck=useRef<string|null>(null);
 type Receipt={ticketId:string;operation_id:string;message:string;
  sequence:number;code:string};
 const [pendingReceipt,setPendingReceipt]=useState<Receipt|null>(null);
 const [readbackWasLoading,setReadbackWasLoading]=useState(false);
 const [confirmedReceipt,setConfirmedReceipt]=useState<number|null>(null);
 // A D1 handler ACK is not enough to discard unsaved merchant text.
 // First request a separate authenticated Owner detail revalidation.
 useEffect(()=>{
  const op=messageOp.current,ack=messageFetcher.data;
  if(!ticket||!op||messageFetcher.state!=="idle"||!ack||
     ack.ok!==true||ack.ticket_id!==ticket.ticket_id||
     ack.operation_id!==op.operation_id||
     !["persisted_for_customer_account","already_persisted"].includes(ack.code)||
     typeof ack.sequence!=="number"||
     !Number.isSafeInteger(ack.sequence)||ack.sequence<1||
     processedAck.current===op.operation_id)return;
  processedAck.current=op.operation_id;
  setReadbackWasLoading(false);
  setPendingReceipt({ticketId:ticket.ticket_id,
   operation_id:op.operation_id,message:op.message,
   sequence:ack.sequence,code:ack.code});
  revalidator.revalidate();
 },[messageFetcher.state,messageFetcher.data,ticket?.ticket_id,revalidator.revalidate]);
 useEffect(()=>{
  if(pendingReceipt&&revalidator.state==="loading")
   setReadbackWasLoading(true);
 },[pendingReceipt,revalidator.state]);
 useEffect(()=>{
  if(!ticket||!pendingReceipt||!readbackWasLoading||
     revalidator.state!=="idle"||pendingReceipt.ticketId!==ticket.ticket_id)
   return;
  const verdict=verifyWorkContactMessageReadback({
   ticketId:ticket.ticket_id,
   command:{operation_id:pendingReceipt.operation_id,
    message:pendingReceipt.message},
   ack:{ok:true,kind:"contact",code:pendingReceipt.code,
    ticket_id:pendingReceipt.ticketId,
    operation_id:pendingReceipt.operation_id,
    sequence:pendingReceipt.sequence},
   refreshedThread:{ticket_id:ticket.ticket_id,
    messages:data.messages},
  });
  if(verdict.state!=="verified_public_thread_readback")return;
  // Only a matching refreshed public thread authorizes clearing the editor.
  if(messageOp.current?.operation_id!==pendingReceipt.operation_id)return;
  messageOp.current=null;
  setMessageDraft("");
  setConfirmedReceipt(pendingReceipt.sequence);
  setPendingReceipt(null);
  setReadbackWasLoading(false);
 },[ticket?.ticket_id,data.messages,pendingReceipt,
  readbackWasLoading,revalidator.state]);
 const sendMessage=()=>{
  if(!ticket||data.can_post_message!==true||
    messageFetcher.state!=="idle")return;
  const message=messageDraft.trim();
  if(!message||message.length>1000)return;
  // An uncertain delivery is retried with the SAME payload and receipt ID.
  if(messageOp.current&&messageOp.current.message!==message)return;
  const op=messageOp.current||{
   operation_id:"jill:work:contact:msg:"+crypto.randomUUID(),message,
  };
  messageOp.current=op;
  setConfirmedReceipt(null);
  messageFetcher.submit({
   ticket_id:ticket.ticket_id,operation_id:op.operation_id,
   message:op.message,
  },{method:"post",encType:"application/json",
   action:contactTicketPath(ticket.ticket_id)+"/message"});
 };
 return <div className="jill-messages__reply jill-actions">
   <div className="jill-actions__body jill-actions__body--message">
        <label htmlFor="work-contact-public-message">Message to customer</label>
        <textarea id="work-contact-public-message" value={messageDraft}
          maxLength={1000} rows={4} disabled={messageFetcher.state!=="idle"||
           pendingReceipt!==null}
          onChange={event=>setMessageDraft(event.currentTarget.value)}/>
        <button className="jill-actions__primary" type="button" disabled={messageFetcher.state!=="idle"||
         pendingReceipt!==null||!messageDraft.trim()||Boolean(messageOp.current&&
         messageOp.current.message!==messageDraft.trim())}
         onClick={sendMessage}>Send reply</button>
        {pendingReceipt&&<div role="status">
         <p>Reply saved. Checking for it in My JILL…</p>
         <button type="button" disabled={revalidator.state!=="idle"}
          onClick={()=>{setReadbackWasLoading(false);revalidator.revalidate();}}>
          {revalidator.state==="idle"?"Verify saved message":"Verifying…"}
         </button>
        </div>}
        {confirmedReceipt!==null&&
         <p role="status">Reply #{confirmedReceipt} verified in My JILL.</p>}
        {messageFetcher.data&&messageFetcher.data.ok!==true&&
         <p role="alert">Reply could not be verified. Retry with the same message.</p>}

   </div>
 </div>;
}
