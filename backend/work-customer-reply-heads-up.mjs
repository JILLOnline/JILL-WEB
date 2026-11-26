// Server-only, side-effect-free rehearsal. No network, queue writer or provider.
// Inputs are private snapshots read by the server, never an HTTP request body.
const SHOP='jill-work.myshopify.com';
const uuid='[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
const orderOperation=new RegExp('^jill:hq:message:'+uuid+'$');
const contactOperation=new RegExp('^jill:work:contact:msg:'+uuid+'$');
const orderId=new RegExp('^jill:'+uuid+'$');
const ticketId=new RegExp('^jill:contact:'+uuid+'$');
const owner=/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/;

// Pair the committed private operation with its appearance in the canonical
// public projection and the server-owned thread binding. A caller supplies
// neither an email/phone nor a visibility bit on the event.
function committedReply({shop,ownership,event,thread}={}){
  if(shop!==SHOP||!event||!thread||!owner.test(ownership?.owner_customer_gid))return null;
  if(orderOperation.test(event.event_id)&&orderId.test(event.submission_id)&&
     ownership.submission_id===event.submission_id&&thread.submission_id===event.submission_id&&
     thread.timeline_version===2&&event.source==='merchant'&&!event.internal_note&&!event.evidence_ref&&
     /^shopify:WORK:staff:[1-9][0-9]*$/.test(event.actor)&&
     thread.timeline?.some(entry=>entry.revision===event.revision&&entry.public_reply===true&&
       entry.kind==='merchant_message'&&entry.author==='jill'&&entry.note===event.public_note&&
       typeof entry.note==='string'&&entry.note.trim())){
    return {route:'messages',threadId:event.submission_id,operationId:event.event_id,
      ownerGid:ownership.owner_customer_gid,sequence:event.revision};
  }
  if(contactOperation.test(event.operation_id)&&ticketId.test(event.ticket_id)&&
     ownership.ticket_id===event.ticket_id&&thread.ticket_id===event.ticket_id&&
     event.shop===SHOP&&/^[1-9][0-9]*$/.test(event.actor_staff_id)&&
     thread.messages?.some(entry=>entry.author==='jill'&&
       (entry.source_sequence??entry.sequence)===event.sequence&&
       typeof entry.text==='string'&&entry.text.trim()&&entry.text===event.body_text)){
    return {route:'contact-requests',threadId:event.ticket_id,operationId:event.operation_id,
      ownerGid:ownership.owner_customer_gid,sequence:event.sequence};
  }
  return null;
}

function channelFor(account){
  if(account.suppressed!==false||
     (account.preference?.verified===true&&account.preference.channel==='in_app'))return null;
  const email=account.email;
  const sms=account.sms;
  const emailOK=email?.verified===true&&email.eligible===true&&email.suppressed===false&&
    typeof email.address==='string'&&email.address.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.address);
  const smsOK=sms?.verified===true&&sms.eligible===true&&sms.suppressed===false&&
    sms.replyAlertsOptIn===true&&typeof sms.number==='string'&&/^\+[1-9][0-9]{7,14}$/.test(sms.number);
  const preferSms=account.preference?.verified===true&&account.preference.channel==='sms';
  if(smsOK&&(preferSms||!emailOK))return {channel:'sms',recipient:sms.number};
  if(emailOK)return {channel:'email',recipient:email.address};
  return null;
}

// The registered HTTPS page and separately pinned origin must come from a
// verified WORK sign-in round trip. Never substitute a storefront or HQ URL.
function conversationLink(page,route,id){
  if(page?.shop!==SHOP||page.handle!=='jill-account-dashboard'||page.signInVerified!==true)return null;
  try{
    const url=new URL(page.url);
    if(url.protocol!=='https:'||url.origin!==page.pinnedOrigin||url.username||url.password||
       url.search||url.hash||url.pathname==='/')return null;
    url.pathname=url.pathname.replace(/\/$/,'')+'/'+route;
    url.searchParams.set('conversation',id);
    return url.href;
  }catch{return null;}
}

// A single reconciliation under the existing outbox's operation-key lock.
// Existing rows (including legacy email, suppressed, uncertain, or completed
// attempts) consume the same canonical operation across channels and retries.
// This function only returns proposed reservations. Nothing persists them.
export function previewWorkReplyHeadsUps({replies=[],accounts=[],page=null,outbox=null}={}){
  if(!Array.isArray(outbox)||outbox.some(row=>typeof row?.operation_id!=='string'||!row.operation_id))return [];
  const reserved=new Set(outbox.map(row=>row.operation_id));
  // A conflicting ownership/sequence for one source operation is corruption.
  // Reject the batch before proposing anything to a caller.
  const unique=new Map();
  for(const snapshot of replies){
    const reply=committedReply(snapshot);
    if(!reply)continue;
    const previous=unique.get(reply.operationId);
    if(previous&&(previous.ownerGid!==reply.ownerGid||previous.threadId!==reply.threadId||
       previous.sequence!==reply.sequence))throw Error('conflicting_reply_operation');
    unique.set(reply.operationId,reply);
  }
  const plans=[];
  for(const reply of unique.values()){
    if(reserved.has(reply.operationId))continue;
    const matches=accounts.filter(item=>item.shop===SHOP&&item.ownerGid===reply.ownerGid);
    const contact=matches.length===1?channelFor(matches[0]):null;
    const link=conversationLink(page,reply.route,reply.threadId);
    if(!contact||!link){
      plans.push({operation_id:reply.operationId,state:'suppressed',delivery_verified:false});
      continue;
    }
    plans.push({operation_id:reply.operationId,...contact,subject:'A reply from JILL',
      body:'JILL replied. Sign in to My JILL to view your conversation: '+link,
      state:'preview',delivery_verified:false});
  }
  return plans;
}

// A timeout, a queued row or provider acceptance alone cannot prove delivery.
// The receipt adapter must verify authenticity and bind the provider message
// to the reservation. This candidate has no provider adapter.
export function workReplyDeliveryState(row,receipt){
  if(row?.shop!==SHOP||!['submitted','unconfirmed','accepted','delivered','failed'].includes(row.state)||
     !row.operation_id||typeof row.provider_message_id!=='string'||!row.provider_message_id||!['email','sms'].includes(row.channel)||
     !receipt||receipt.authenticated!==true||receipt.shop!==SHOP||
     receipt.operation_id!==row.operation_id||receipt.channel!==row.channel||
     receipt.provider_message_id!==row.provider_message_id)return 'unconfirmed';
  return ['accepted','delivered','failed'].includes(receipt.status)?receipt.status:'unconfirmed';
}
