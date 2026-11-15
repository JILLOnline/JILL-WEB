// SOURCE ONLY. Public composition is canonically OFF. Private transaction
// kernel has no provider/storage default, financial rule or route.
import {workEventQuoteSource} from '../../backend/work-event-intake.mjs';
import {agreementHash,readAcceptedWorkQuoteForDraft} from './work-quote-agreement.mjs';
import {readWorkMerchantPermission} from './merchant-access.mjs';
const SHOP='jill-work.myshopify.com',UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const RID=/^[A-Za-z0-9._:-]{3,128}$/;
const fail=()=>{throw Error('booking_unverified');};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const overlap=(a,b)=>a.start_ms<b.end_ms&&b.start_ms<a.end_ms; // half-open UTC
const out=(state,reason)=>Object.freeze({state,...(reason?{reason}:{}),can_confirm_booking:false,can_create_calendar_event:false});
function interval(x){if(!integer(x?.start_ms)||!integer(x.end_ms)||x.end_ms<=x.start_ms)fail();return x;}
function validStoredBooking(b,receipts){
 const receipt=receipts.find(r=>r.operation_id===b.operation_id);
 return b.state==='confirmed'&&b.command?.shop===SHOP&&b.booking_id===b.command.booking_id&&b.operation_id===b.command.operation_id&&receipt?.state==='confirmed'&&receipt.booking_id===b.booking_id&&
  receipt.input_sha256===b.input_sha256&&/^[a-f0-9]{64}$/.test(b.gate_receipt_sha256||'')&&
  receipt.gate_receipt_sha256===b.gate_receipt_sha256&&b.input_sha256===agreementHash(b.command);
}
function travel(snapshot,from,to,kind,start,end,edge){
 if(from===to)return 0;
 const candidates=snapshot.travel.filter(r=>r.from_venue_id===from&&r.to_venue_id===to&&r.kind===kind&&
   integer(r.duration_ms)&&integer(r.valid_from_ms)&&integer(r.valid_to_ms)&&
   r.valid_from_ms<=(edge==='arrival'?start-r.duration_ms:start)&&
   r.valid_to_ms>=(edge==='departure'?end+r.duration_ms:end));
 if(candidates.length!==1)fail();return candidates[0].duration_ms;
}
function peak(loads,start,end){
 const points=[start,...loads.flatMap(x=>[x.start_ms,x.end_ms]).filter(x=>x>start&&x<end)];
 return Math.max(0,...points.map(at=>loads.reduce((sum,x)=>sum+(x.start_ms<=at&&at<x.end_ms?x.quantity:0),0)));
}
// Data-only query. Neither an available result nor an input paid/approved
// label grants confirmation permission. Same evaluator is used in transaction.
export function inspectWorkEventAvailability(command,snapshot){
 try{
  if(snapshot?.complete!==true||!Array.isArray(snapshot.resources)||snapshot.resources.length>1000||
    !Array.isArray(snapshot.bookings)||snapshot.bookings.length>1000||!Array.isArray(snapshot.receipts)||
    !Array.isArray(snapshot.travel)||snapshot.travel.length>10000||!Array.isArray(command.needs)||
    !command.needs.length||command.needs.length>50||new Set(command.needs.map(n=>n.resource_id)).size!==command.needs.length||
    new Set(snapshot.resources.map(r=>r.resource_id)).size!==snapshot.resources.length)fail();
  if(!integer(command.start_ms)||!integer(command.end_ms)||command.end_ms<=command.start_ms||!integer(command.setup_ms)||!integer(command.teardown_ms))fail();
  const occupied=interval({start_ms:command.start_ms-command.setup_ms,end_ms:command.end_ms+command.teardown_ms});
  const active=snapshot.bookings.filter(b=>b.state==='confirmed');
  if(active.some(b=>!validStoredBooking(b,snapshot.receipts)))fail();
  let crew=0,venue=0;const results=[];
  for(const need of command.needs){
   const r=snapshot.resources.find(x=>x.resource_id===need.resource_id);
   if(!r||!RID.test(need.resource_id)||!integer(need.quantity)||need.quantity<1||
    !['crew','equipment','venue'].includes(r.kind)||!integer(r.capacity)||
    !Array.isArray(r.windows)||!Array.isArray(r.unavailable))fail();
   if(r.kind==='crew'){crew++;if(need.quantity!==1||r.capacity>1)fail();}
   if(r.kind==='venue'){venue++;if(r.resource_id!==command.venue_id||need.quantity!==1||r.venue_sha256!==command.venue_sha256)fail();}
   if(need.quantity>r.capacity){results.push('conflicting');continue;}
   let available=false,unknown=false;
   for(const window of r.windows){
    try{
     interval(window);
     if(!snapshot.resources.some(v=>v.kind==='venue'&&v.resource_id===window.origin_venue_id)||
       !snapshot.resources.some(v=>v.kind==='venue'&&v.resource_id===window.destination_venue_id))fail();
     const before=r.kind==='venue'?0:travel(snapshot,window.origin_venue_id,command.venue_id,r.kind,occupied.start_ms,occupied.start_ms,'arrival');
     const after=r.kind==='venue'?0:travel(snapshot,command.venue_id,window.destination_venue_id,r.kind,occupied.end_ms,occupied.end_ms,'departure');
     const envelope=interval({start_ms:occupied.start_ms-before,end_ms:occupied.end_ms+after});
     if(window.start_ms>envelope.start_ms||window.end_ms<envelope.end_ms)continue;
     if(r.unavailable.some(block=>overlap(envelope,interval(block))))continue;
     const loads=[];let mobileQuantity=0;
     for(const old of active){
      const allocation=old.command.needs.find(n=>n.resource_id===need.resource_id);if(!allocation)continue;
      if(!integer(allocation.quantity)||allocation.quantity<1)fail();
      const prior=interval({start_ms:old.command.start_ms-old.command.setup_ms,end_ms:old.command.end_ms+old.command.teardown_ms});
      // A verified shift origin/destination supersedes earlier/later shifts.
      if(!overlap(prior,window))continue;
      let start=prior.start_ms,end=prior.end_ms;
      if(r.kind!=='venue'&&old.command.venue_id!==command.venue_id){
       if(end<=occupied.start_ms)end+=travel(snapshot,old.command.venue_id,command.venue_id,r.kind,end,occupied.start_ms);
       else if(start>=occupied.end_ms)start-=travel(snapshot,command.venue_id,old.command.venue_id,r.kind,occupied.end_ms,start);
      }
      const load={start_ms:start,end_ms:end,quantity:allocation.quantity};
      if(!overlap(load,occupied))continue;
      // Mobile pooled equipment is conservatively dedicated across all
      // conflicting journeys; do not assume untracked unit interchangeability.
      if(r.kind==='equipment'&&old.command.venue_id!==command.venue_id)mobileQuantity+=allocation.quantity;
      else loads.push(load);
     }
     if(need.quantity+mobileQuantity+peak(loads,occupied.start_ms,occupied.end_ms)<=r.capacity){available=true;break;}
    }catch{unknown=true;}
   }
   results.push(available?'available':unknown?'unavailable':'conflicting');
  }
  if(!crew||venue!==1)fail();
  return out(results.includes('unavailable')?'unavailable':results.includes('conflicting')?'conflicting':'available');
 }catch{return out('unavailable');}
}
function requestFields(options,mapped,accepted,staffId){
 const {bookingId,operationId,venueId,needs,setupMs,teardownMs}=options;
 if(!/^jill:booking:[0-9a-f-]{36}$/.test(bookingId||'')||!UUID.test(bookingId.slice(13))||!UUID.test(operationId||'')||!RID.test(venueId||'')||
  !integer(setupMs)||!integer(teardownMs)||!Array.isArray(needs)||!needs.length||needs.length>50||
  needs.some(n=>!n||Object.keys(n).sort().join(',')!=='quantity,resource_id'||!RID.test(n.resource_id)||!integer(n.quantity)||n.quantity<1)||
  new Set(needs.map(n=>n.resource_id)).size!==needs.length)fail();
 const requested=mapped.event_context.requested;
 return Object.freeze({version:1,shop:SHOP,booking_id:bookingId,operation_id:operationId,request_id:mapped.submissionId,
  customer_gid:accepted.terms.customer_gid,agreement_revision:accepted.terms.revision,agreement_hash:accepted.hash,
  acceptance_operation_id:accepted.operationId,source_sha256:accepted.terms.source_sha256,source_revision:accepted.terms.source_revision,
  staff_id:staffId,start_ms:Date.parse(requested.start_utc),end_ms:Date.parse(requested.end_utc),time_zone:requested.time_zone,
  venue_id:venueId,venue_sha256:agreementHash(mapped.event_context.venue),setup_ms:setupMs,teardown_ms:teardownMs,
  needs:Object.freeze(needs.map(n=>Object.freeze({...n})).sort((a,b)=>a.resource_id.localeCompare(b.resource_id)))});
}
export function prepareWorkEventBookingCommand(options,accepted,staffId){
 return requestFields(options,workEventQuoteSource(options.eventProof,{nowMs:(options.now??Date.now)()}),accepted,staffId);
}
function validGate(gate,command,staffId){return gate?.state==='verified'&&/^([a-f0-9]{64})$/.test(gate.receipt_sha256||'')&&gate.request_id===command.request_id&&gate.agreement_revision===command.agreement_revision&&gate.agreement_hash===command.agreement_hash&&gate.staff_id===staffId;}
function policyFailure(gate){return {...out('policy_unresolved'),...(typeof gate?.reason==='string'?{reason:gate.reason}:{})};}
function resourceFailure(result,gate){return gate?.payment_verified===true?{...result,state:'needs_reconciliation',reason:'payment_received_resources_unavailable',hq_follow_up:true}:result;}
async function actor(authorize){const a=await authorize();if(a?.allowed!==true||!/^[1-9][0-9]*$/.test(a.staffId||''))fail();return a;}
// Private canonical kernel. Storage MUST execute callback on one serializable
// read/write transaction, rollback on throw, and enforce unique op/booking/request.
// No production adapter wiring/gate verifier is enabled; caller flags are no proof.
export async function reserveWorkEventBooking(options={}){
 const {storage,authorize,verifyConfirmationGate,eventProof,agreementRevision,acceptanceOperationId,now=Date.now}=options;
 if(typeof storage?.transaction!=='function'||typeof authorize!=='function')return out('unavailable');
 try{
  return await storage.transaction(async tx=>{
   const initial=await actor(authorize),mapped=workEventQuoteSource(eventProof,{nowMs:now()});
   const accepted=await readAcceptedWorkQuoteForDraft({db:tx.db,submissionId:mapped.submissionId,
    revision:agreementRevision,operationId:acceptanceOperationId,readAuthorizedSource:async()=>mapped.source,nowMs:now()});
   const command=prepareWorkEventBookingCommand(options,accepted,initial.staffId),inputHash=agreementHash(command);
   const receipt=await tx.readReceipt(command.operation_id);
   if(receipt){
    const booking=await tx.readBooking(receipt.booking_id);
    if(receipt.input_sha256!==inputHash||!booking||!validStoredBooking(booking,[receipt]))return out('conflicting');
    if((await actor(authorize)).staffId!==initial.staffId)fail();
    return {...out('confirmed'),booking_id:booking.booking_id,retry:true};
   }
   if(await tx.findRequestBooking(command.request_id)||await tx.readBooking(command.booking_id))return out('conflicting');
   if(typeof verifyConfirmationGate!=='function')return out('policy_unresolved');
   let gate=await verifyConfirmationGate({tx,command});
   // Opaque policy/contract proof, never a local payment state or default rule.
   if(!validGate(gate,command,initial.staffId))return policyFailure(gate);
   // Resources and agreement are reread in the same serializable transaction/read set as insert.
   const current=await readAcceptedWorkQuoteForDraft({db:tx.db,submissionId:command.request_id,
    revision:agreementRevision,operationId:acceptanceOperationId,readAuthorizedSource:async()=>mapped.source,nowMs:now()});
   if(current.hash!==accepted.hash||(await actor(authorize)).staffId!==initial.staffId)fail();
   workEventQuoteSource(eventProof,{nowMs:now()});
   const snapshot=await tx.readSnapshot(command);
   if(snapshot.review_issues?.length)return resourceFailure({...out('unavailable','resource_review_required'),review_issues:snapshot.review_issues},gate);
   if(typeof tx.readResourcePlan==='function'){const plan=await tx.readResourcePlan(command,snapshot);if(plan.state!=='verified')return resourceFailure({...out('unavailable','resource_plan_review_required'),review_issues:plan.review_issues},gate);}
   const availability=inspectWorkEventAvailability(command,snapshot);
   if(availability.state!=='available')return resourceFailure(availability,gate);
   if(gate.payment_verified===true){gate=await verifyConfirmationGate({tx,command});if(!validGate(gate,command,initial.staffId))return policyFailure(gate);}
   const booking={booking_id:command.booking_id,operation_id:command.operation_id,state:'confirmed',command,input_sha256:inputHash,gate_receipt_sha256:gate.receipt_sha256};
   await tx.insertBooking(booking);
   await tx.insertReceipt({operation_id:command.operation_id,booking_id:command.booking_id,input_sha256:inputHash,gate_receipt_sha256:gate.receipt_sha256,state:'confirmed'});
   const stored=await tx.readBooking(command.booking_id),storedReceipt=await tx.readReceipt(command.operation_id);
   if(!stored||!validStoredBooking(stored,[storedReceipt])||stored.input_sha256!==inputHash)fail();
   if((await actor(authorize)).staffId!==initial.staffId)fail();
   return {...out('confirmed'),booking_id:stored.booking_id,retry:false};
  },{validUntilMs:eventProof?.verified_at_ms+120000});
 }catch{return out('unavailable');}
}
export async function readWorkEventBookingCalendar({storage,authorize}={}){
 try{return await storage.transaction(async tx=>{
  await actor(authorize);const s=await tx.readSnapshot();
  if(s?.complete!==true||!Array.isArray(s.bookings)||!Array.isArray(s.receipts))fail();
  const bookings=s.bookings.filter(b=>b.state==='confirmed');if(bookings.some(b=>!validStoredBooking(b,s.receipts)))fail();
  await actor(authorize);
  return {state:'available',events:bookings.map(b=>({booking_id:b.booking_id,request_id:b.command.request_id,
   start_at:new Date(b.command.start_ms).toISOString(),end_at:new Date(b.command.end_ms).toISOString(),time_zone:b.command.time_zone}))};
 });}catch{return {state:'unavailable',events:null};}
}
export async function confirmAuthorizedWorkEventBooking(options={}){
 if(options.enabled!==true)return out('not_connected');
 try{
  const {session}=await options.authenticate.admin(options.request);
  const access=await readWorkMerchantPermission({db:options.db,session,action:'booking.confirm'});
  // Canonical policy is OFF, and no commissioned policy verifier/storage exists.
  return out(access.allowed?'execution_unavailable':access.code==='feature_not_enabled'?'policy_off':'permission_denied');
 }catch{return out('permission_denied');}
}
