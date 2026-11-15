// Approved HQ-managed sources. Private source composition only; no route or binding.
import {agreementHash,readAcceptedWorkQuoteForDraft} from './work-quote-agreement.mjs';
import {workEventQuoteSource} from '../../backend/work-event-intake.mjs';
import {prepareWorkEventBookingCommand,inspectWorkEventAvailability} from './work-event-booking.mjs';
import {createWorkBookingD1Storage} from './work-event-booking-d1.mjs';
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {requireWorkMerchantIdentity} from '../../backend/jill-merchant-auth.mjs';
import {evaluateJillMerchantPermission} from '../../backend/jill-merchant-policy.mjs';
const SHOP='jill-work.myshopify.com',ACTION='booking.resources.manage';
const ID=/^[A-Za-z0-9._:-]{3,128}$/,UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/,HASH=/^[a-f0-9]{64}$/;
const kinds=['crew','equipment','venue','travel'];
const int=x=>Number.isSafeInteger(x)&&x>=0;
const requireValue=x=>{if(!x)throw Error('invalid_resource');};
function keys(x,list){requireValue(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...list].sort().join(','));}
function intervals(a,locations=false){
 requireValue(Array.isArray(a)&&a.length<=100);return a.map(w=>{keys(w,locations?['start_ms','end_ms','origin_venue_id','destination_venue_id']:['start_ms','end_ms']);requireValue(int(w.start_ms)&&int(w.end_ms)&&w.end_ms>w.start_ms);if(locations)requireValue(ID.test(w.origin_venue_id)&&ID.test(w.destination_venue_id));return {...w};});
}
export function workBookingScheduleHash(c){return agreementHash(Object.fromEntries(['request_id','source_revision','source_sha256','agreement_revision','agreement_hash','start_ms','end_ms','setup_ms','teardown_ms','venue_id','venue_sha256','needs'].map(k=>[k,c[k]])));}
function normalize(kind,id,d){
 if(kind==='travel'){
  keys(d,['request_id','from_venue_id','to_venue_id','kind','base_duration_ms','buffer_ms','valid_from_ms','valid_to_ms','schedule_sha256','dependencies']);
  requireValue(/^jill:event:[0-9a-f-]{36}$/.test(d.request_id)&&ID.test(d.from_venue_id)&&ID.test(d.to_venue_id)&&d.from_venue_id!==d.to_venue_id&&['crew','equipment'].includes(d.kind)&&int(d.base_duration_ms)&&int(d.buffer_ms)&&int(d.base_duration_ms+d.buffer_ms)&&int(d.valid_from_ms)&&int(d.valid_to_ms)&&d.valid_to_ms>d.valid_from_ms&&HASH.test(d.schedule_sha256));
  requireValue(Array.isArray(d.dependencies)&&d.dependencies.length>=2&&d.dependencies.length<=100);
  const dependencies=d.dependencies.map(x=>{keys(x,['kind','fact_id','revision']);requireValue(['crew','equipment','venue'].includes(x.kind)&&ID.test(x.fact_id)&&int(x.revision)&&x.revision>0);return {...x};}).sort((a,b)=>(a.kind+':'+a.fact_id).localeCompare(b.kind+':'+b.fact_id));
  requireValue(new Set(dependencies.map(x=>x.kind+':'+x.fact_id)).size===dependencies.length);
  for(const venue of [d.from_venue_id,d.to_venue_id])requireValue(dependencies.some(x=>x.kind==='venue'&&x.fact_id===venue));
  return {...d,dependencies,duration_ms:d.base_duration_ms+d.buffer_ms};
 }
 keys(d,['resource_id','kind','capacity','windows','unavailable',...(kind==='venue'?['venue_sha256','setup_windows','teardown_windows']:[])]);
 requireValue(d.resource_id===id&&d.kind===kind&&int(d.capacity)&&(kind!=='crew'||d.capacity<=1));
 const windows=intervals(d.windows,true),unavailable=intervals(d.unavailable);
 if(kind==='venue')requireValue(HASH.test(d.venue_sha256));
 return {...d,windows,unavailable,...(kind==='venue'?{setup_windows:intervals(d.setup_windows),teardown_windows:intervals(d.teardown_windows)}:{})};
}
function requiredIds({command,facts}){
 const ids=new Set(command?.needs?.map(x=>x.resource_id)||[]);
 for(const row of facts){const d=JSON.parse(row.data_json);if(ids.has(row.fact_id)&&row.kind!=='travel')for(const w of d.windows||[]){ids.add(w.origin_venue_id);ids.add(w.destination_venue_id);}}
 for(const row of facts){const d=JSON.parse(row.data_json);if(row.kind==='travel'&&d.request_id===command?.request_id)for(const dep of d.dependencies||[])ids.add(dep.fact_id);}
 return ids;
}
const issue=(row,reason)=>({state:'unavailable',reason});
async function verifyHQFact(row,context){
 const {command,db,facts}=context;if(!command)return {state:'irrelevant'};
 if(row.kind==='travel'?row.data.request_id!==command.request_id:!requiredIds(context).has(row.fact_id))return {state:'irrelevant'};
 const clock=context.clock;
 if(row.expires_at_ms<=clock)return issue(row,'review_expired');
 if(row.valid_from_ms>clock||row.verified_at_ms>clock)return issue(row,'review_not_current');
 if(row.source_id!==`hq:${row.kind}:${row.fact_id}`||!Number.isSafeInteger(Number(row.source_revision))||Number(row.source_revision)<1)return issue(row,'source_unverified');
 const saved=await db.prepare('SELECT record_json FROM jill_work_booking_fact_reviews WHERE shop=? AND operation_id=?').bind(SHOP,row.data.review_operation_id).first();
 if(!saved)return issue(row,'review_receipt_missing');const review=JSON.parse(saved.record_json);
 if(review.state!=='reviewed')return issue(row,'record_needs_review');
 const {data,...stored}=row;
 if(review.row_sha256!==agreementHash(stored)||review.kind!==row.kind||review.fact_id!==row.fact_id||review.revision!==Number(row.source_revision))return issue(row,'review_superseded');
 if(!await currentReviewer(db,review))return issue(row,'reviewer_authorization_changed');
 if(row.kind==='travel'){
  if(row.data.schedule_sha256!==workBookingScheduleHash(command))return issue(row,'travel_schedule_changed');
  for(const dep of row.data.dependencies){const current=facts.find(f=>f.kind===dep.kind&&f.fact_id===dep.fact_id);if(!current||Number(current.source_revision)!==dep.revision)return issue(row,'travel_resource_changed');}
  for(const need of command.needs){const resource=facts.find(f=>f.fact_id===need.resource_id);if(resource?.kind===row.data.kind&&!row.data.dependencies.some(d=>d.kind===resource.kind&&d.fact_id===resource.fact_id))return issue(row,'travel_resource_unreviewed');}
 }
 return {...row,state:'verified'};
}
function snapshotIssues({command,resources,travel,bookings}){
 if(!command)return [];const issues=[],start=command.start_ms-command.setup_ms,end=command.end_ms+command.teardown_ms;
 const add=(resource_id,reason)=>{if(!issues.some(x=>x.resource_id===resource_id&&x.reason===reason))issues.push({resource_id,reason});};
 const covers=(windows,a,b)=>windows?.some(w=>w.start_ms<=a&&w.end_ms>=b);
 const venue=resources.find(r=>r.resource_id===command.venue_id&&r.kind==='venue');
 if(venue){if(command.setup_ms>0&&!covers(venue.setup_windows,start,command.start_ms))add(venue.resource_id,'venue_setup_restricted');if(command.teardown_ms>0&&!covers(venue.teardown_windows,command.end_ms,end))add(venue.resource_id,'venue_teardown_restricted');}
 const route=(from,to,kind)=>{if(from!==to&&!travel.some(t=>t.from_venue_id===from&&t.to_venue_id===to&&t.kind===kind))add(`${kind}:${from}->${to}`,'travel_review_missing');};
 for(const need of command.needs){const r=resources.find(r=>r.resource_id===need.resource_id);if(!r||r.kind==='venue')continue;
  for(const w of r.windows.filter(w=>w.start_ms<end&&w.end_ms>start)){route(w.origin_venue_id,command.venue_id,r.kind);route(command.venue_id,w.destination_venue_id,r.kind);
   for(const old of bookings.filter(b=>b.state==='confirmed'&&b.command.needs.some(n=>n.resource_id===need.resource_id))){const c=old.command,a=c.start_ms-c.setup_ms,b=c.end_ms+c.teardown_ms;if(a>=w.end_ms||b<=w.start_ms)continue;if(b<=start)route(c.venue_id,command.venue_id,r.kind);else if(a>=end)route(command.venue_id,c.venue_id,r.kind);}
  }
 }
 return issues;
}
export function createHQWorkBookingStorage({enabled=false,db,now=Date.now}={}){
 return createWorkBookingD1Storage({enabled,db,now,verifyFact:verifyHQFact,reviewSnapshot:snapshotIssues,reviewPlan:verifyPlanInTransaction});
}
// Caller supplies only an SDK-verified online merchant session; no HTTP ingress.
export async function editHQWorkBookingResource({enabled=false,db,session,operationId,kind,factId,expectedRevision,data,reviewed,validFromMs,expiresAtMs,now=Date.now}={}){
 if(enabled!==true)return {state:'off'};
 let identity;try{identity=requireWorkMerchantIdentity(session);}catch{return {state:'denied',reason:'unauthenticated'};}
 let payload;try{requireValue(kinds.includes(kind)&&ID.test(factId)&&UUID.test(operationId)&&int(expectedRevision)&&expectedRevision<Number.MAX_SAFE_INTEGER&&typeof reviewed==='boolean'&&int(validFromMs)&&int(expiresAtMs)&&expiresAtMs>now()&&validFromMs<=now()&&expiresAtMs>validFromMs);payload=normalize(kind,factId,data);}catch{return {state:'denied',reason:'invalid_resource'};}
 const inputHash=agreementHash({operationId,kind,factId,expectedRevision,payload,reviewed,validFromMs,expiresAtMs,actor:identity.staffId});
 const storage=createHQWorkBookingStorage({enabled:true,db,now});
 try{return await storage.transaction(async tx=>{
  const auth=await readWorkMerchantPermission({db:tx.db,session,action:ACTION});if(!auth.allowed)return {state:'denied',reason:auth.code};
  const old=await tx.readReview(operationId),current=await tx.readFact(kind,factId);
  if(old){if(old.input_sha256!==inputHash||old.actor.staffId!==identity.staffId)return {state:'conflicting',reason:'operation_changed'};return current&&old.row_sha256===agreementHash(current)?{state:old.state,revision:old.revision,retry:true}:{state:'conflicting',reason:'review_superseded'};}
  if((current?Number(current.source_revision):0)!==expectedRevision)return {state:'conflicting',reason:'revision_changed'};
  const revision=expectedRevision+1,record={...payload,review_operation_id:operationId};
  const row={shop:SHOP,kind,fact_id:factId,source_id:`hq:${kind}:${factId}`,source_revision:String(revision),verified_at_ms:now(),valid_from_ms:validFromMs,expires_at_ms:expiresAtMs,payload_sha256:agreementHash(record),data_json:JSON.stringify(record)};
  const review={operation_id:operationId,input_sha256:inputHash,kind,fact_id:factId,revision,state:reviewed?'reviewed':'needs_review',row_sha256:agreementHash(row),actor:{staffId:identity.staffId,shopifyAccountOwner:identity.shopifyAccountOwner}};
  await tx.stageFact(row,review);return {state:review.state,revision,retry:false};
 },{validUntilMs:Math.min(expiresAtMs,session.expires?.getTime()??expiresAtMs)});}catch{return {state:'unavailable',reason:'resource_storage_unavailable'};}
}


// These are HQ-only evidence projections, never booking/calendar commands.
const planFields=['shop','request_id','customer_gid','source_revision','source_sha256','agreement_revision','agreement_hash','acceptance_operation_id','start_ms','end_ms','time_zone','venue_id','venue_sha256','setup_ms','teardown_ms','needs'];
const binding=c=>Object.fromEntries(planFields.map(k=>[k,c[k]]));
const planResult=(state,review_issues=[],extra={})=>({state,review_issues,...extra,can_confirm_booking:false,can_create_calendar_event:false});
async function currentReviewer(db,review){
 const authority=await db.prepare('SELECT shop,environment,app_client_id,owner_staff_id,policy_version FROM jill_merchant_authority WHERE shop=?').bind(SHOP).first();
 const grant=await db.prepare('SELECT shop,staff_id,role,active,capabilities_json FROM jill_merchant_grants WHERE shop=? AND staff_id=?').bind(SHOP,review.actor.staffId).first();
 return evaluateJillMerchantPermission({identity:{shop:SHOP,scopes:[],...review.actor},authority,grant,action:ACTION}).allowed;
}
function comparePlan(plan,command,snapshot,nowMs){
 const issues=[...(snapshot.review_issues||[])],b=plan.binding,c=binding(command);
 const changed=(fields,reason)=>{if(fields.some(k=>agreementHash(b[k])!==agreementHash(c[k])))issues.push({reason});};
 changed(['request_id','customer_gid','source_revision','source_sha256'],'request_source_changed');
 changed(['agreement_revision','agreement_hash','acceptance_operation_id'],'agreement_superseded');
 changed(['start_ms','end_ms','time_zone','setup_ms','teardown_ms'],'event_schedule_changed');
 changed(['venue_id','venue_sha256'],'event_location_changed');changed(['needs'],'resource_requirements_changed');
 if(plan.expires_at_ms<=nowMs)issues.push({reason:'resource_plan_expired'});
 for(const ref of plan.reviews){const current=snapshot.reviewed_facts.find(r=>r.kind===ref.kind&&r.fact_id===ref.fact_id);if(!current||agreementHash(current)!==agreementHash(ref))issues.push({resource_id:ref.fact_id,kind:ref.kind,reason:'resource_review_changed'});}
 for(const ref of snapshot.reviewed_facts)if(!plan.reviews.some(r=>r.kind===ref.kind&&r.fact_id===ref.fact_id))issues.push({resource_id:ref.fact_id,kind:ref.kind,reason:'resource_review_added'});
 if(snapshot.complete!==true&&!issues.length)issues.push({reason:'resource_proof_unavailable'});
 return issues;
}
async function verifyPlanInTransaction({tx,command,snapshot,nowMs}){
 const plan=await tx.readPlan(command.request_id);
 if(!plan)return planResult('needs_review',[{reason:'resource_plan_missing'}]);
 if(plan.kind!=='resource_plan'||plan.state!=='reviewed'||!await currentReviewer(tx.db,plan))return planResult('needs_review',[{reason:'plan_reviewer_authorization_changed'}]);
 const issues=comparePlan(plan,command,snapshot,nowMs);
 return planResult(issues.length?'needs_review':'verified',issues,{plan_operation_id:plan.operation_id,plan_revision:plan.revision,expires_at_ms:plan.expires_at_ms});
}
async function planCommand(tx,options,staffId){
 const nowMs=(options.now??Date.now)(),mapped=workEventQuoteSource(options.eventProof,{nowMs});
 const previous=await tx.readPlan(mapped.submissionId),changes=[];
 if(previous){const b=previous.binding,r=mapped.event_context.requested;
  if(b.start_ms!==Date.parse(r.start_utc)||b.end_ms!==Date.parse(r.end_utc)||b.time_zone!==r.time_zone)changes.push({reason:'event_schedule_changed'});
  if(b.venue_sha256!==agreementHash(mapped.event_context.venue)||b.venue_id!==options.venueId)changes.push({reason:'event_location_changed'});
  if(b.source_sha256!==mapped.source.sha256)changes.push({reason:'request_source_changed'});
 }
 const head=await tx.db.prepare('SELECT revision FROM jill_work_quote_heads WHERE shop=? AND submission_id=?').bind(SHOP,mapped.submissionId).first();
 if(head?.revision!==options.agreementRevision)return {issues:[{reason:'agreement_superseded'}]};
 let accepted;try{accepted=await readAcceptedWorkQuoteForDraft({db:tx.db,submissionId:mapped.submissionId,revision:options.agreementRevision,operationId:options.acceptanceOperationId,readAuthorizedSource:async()=>mapped.source,nowMs});}catch{return {issues:changes.length?changes:[{reason:'accepted_agreement_unverified'}]};}
 return {command:prepareWorkEventBookingCommand(options,accepted,staffId)};
}
export async function readHQWorkBookingResourcePlan(options={}){
 if(options.enabled!==true)return planResult('off');
 try{requireWorkMerchantIdentity(options.session);}catch{return planResult('denied',[{reason:'unauthenticated'}]);}
 const now=options.now??Date.now,storage=createHQWorkBookingStorage({enabled:true,db:options.db,now});
 try{return await storage.transaction(async tx=>{
  const auth=await readWorkMerchantPermission({db:tx.db,session:options.session,action:ACTION});if(!auth.allowed)return planResult('denied',[{reason:auth.code}]);
  const prepared=await planCommand(tx,options,auth.staffId);if(prepared.issues)return planResult('needs_review',prepared.issues);
  const snapshot=await tx.readSnapshot(prepared.command),result=await tx.readResourcePlan(prepared.command,snapshot);
  return {...result,current_reviews:snapshot.reviewed_facts,availability:inspectWorkEventAvailability(prepared.command,snapshot).state};
 },{validUntilMs:Math.min(options.eventProof?.verified_at_ms+120000,options.session.expires?.getTime()??Infinity)});}catch{return planResult('unavailable',[{reason:'plan_readback_unavailable'}]);}
}
export async function reviewHQWorkBookingResourcePlan(options={}){
 if(options.enabled!==true)return planResult('off');
 let identity;try{identity=requireWorkMerchantIdentity(options.session);}catch{return planResult('denied',[{reason:'unauthenticated'}]);}
 const {planOperationId,expectedPlanRevision,expectedReviews,expiresAtMs}=options,now=options.now??Date.now;
 if(!UUID.test(planOperationId)||!int(expectedPlanRevision)||expectedPlanRevision>=Number.MAX_SAFE_INTEGER||!Array.isArray(expectedReviews)||expectedReviews.length>11000||!int(expiresAtMs)||expiresAtMs<=now())return planResult('denied',[{reason:'invalid_resource_plan'}]);
 const storage=createHQWorkBookingStorage({enabled:true,db:options.db,now});
 try{return await storage.transaction(async tx=>{
  const auth=await readWorkMerchantPermission({db:tx.db,session:options.session,action:ACTION});if(!auth.allowed)return planResult('denied',[{reason:auth.code}]);
  const prepared=await planCommand(tx,options,auth.staffId);if(prepared.issues)return planResult('needs_review',prepared.issues);
  const command=prepared.command,snapshot=await tx.readSnapshot(command),current=await tx.readPlan(command.request_id),old=await tx.readReview(planOperationId);
  const inputHash=agreementHash({binding:binding(command),expectedPlanRevision,expectedReviews,expiresAtMs,actor:identity.staffId});
  if(old){if(old.kind!=='resource_plan'||old.input_sha256!==inputHash||old.actor.staffId!==identity.staffId)return planResult('conflicting',[{reason:'operation_changed'}]);if(current?.operation_id!==old.operation_id)return planResult('needs_review',[{reason:'resource_plan_superseded'}]);return {...await tx.readResourcePlan(command,snapshot),retry:true};}
  if((current?.revision??0)!==expectedPlanRevision)return planResult('conflicting',[{reason:'plan_revision_changed'}]);
  if(snapshot.complete!==true||snapshot.review_issues.length)return planResult('needs_review',snapshot.review_issues.length?snapshot.review_issues:[{reason:'resource_proof_unavailable'}]);
  if(agreementHash(expectedReviews)!==agreementHash(snapshot.reviewed_facts))return planResult('needs_review',[{reason:'resource_review_changed'}]);
  const review={kind:'resource_plan',state:'reviewed',operation_id:planOperationId,input_sha256:inputHash,request_id:command.request_id,revision:expectedPlanRevision+1,binding:binding(command),reviews:snapshot.reviewed_facts,reviewed_at_ms:now(),expires_at_ms:Math.min(expiresAtMs,...snapshot.reviewed_facts.map(r=>r.expires_at_ms)),actor:{staffId:identity.staffId,shopifyAccountOwner:identity.shopifyAccountOwner}};
  await tx.stagePlan(review);return planResult('verified',[],{plan_operation_id:planOperationId,plan_revision:review.revision,expires_at_ms:review.expires_at_ms,retry:false});
 },{validUntilMs:Math.min(expiresAtMs,options.eventProof?.verified_at_ms+120000,options.session.expires?.getTime()??Infinity)});}catch{return planResult('unavailable',[{reason:'plan_review_unavailable'}]);}
}
