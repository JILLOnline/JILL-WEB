// Controlled private claim-to-SDK handoff. Current canonical draft.create
// policy is OFF: no caller/transport/boolean can override it. No route exists.
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {composeAuthorizedWorkDraftCreateCommand,
 readAuthorizedAcceptedWorkDraftOrder,readWorkAcceptedDraftSource} from './work-quote-source-boundary.mjs';
import {advanceWorkCommerce} from './work-quote-agreement.mjs';
import {verifyWorkDraftCreateCommandIntegrity,readWorkDraftCreateAcknowledgment} from './work-draft-order-create-command.mjs';
import {WORK_QUOTE_SHOP_QUERY} from './work-quote-calculation.mjs';
import {readWorkAdminQuery,readWorkAdminJsonResponse,verifyWorkAdminIdentity,workDraftReconciliationReaders} from './work-draft-order-read.mjs';
const conflict=()=>{throw Error('work_draft_dispatch_conflict');};
const result=state=>Object.freeze({state,dispatch_enabled:false,can_create_order:false,
 can_invoice:false,can_charge_customer:false,can_book_event:false});
// Data-only check, never an authorization grant or SDK execution path. The
// only mutation callback below is private to an invocation that won the
// existing durable claim. A restart enters readback, not this callback.
export function verifyWorkDraftDispatchClaim({accepted,bound,command,nowMs=Date.now()}={}){
 if(accepted?.commerceState!=='creating_draft'||accepted.draftGid!==null)conflict();
 try{
  verifyWorkDraftCreateCommandIntegrity({accepted,bound,command,nowMs});
  return true;
 }catch{conflict();}
}
export async function dispatchAuthorizedWorkDraftOrder(options={}){
 if(options.enabled!==true)return result('not_enabled');
 const {request,authenticate,db,submissionId,quoteRevision,operationId}=options;
 const now=options.now??Date.now;
 let sdk;
 try{sdk=await authenticate.admin(request);}catch{return result('permission_denied');}
 const permission=()=>readWorkMerchantPermission({db,session:sdk.session,action:'draft.create'});
 const access=await permission();
 if(!access.allowed)return result(access.code==='feature_not_enabled'?'policy_off':
  access.code==='authority_unavailable'?'unavailable':'permission_denied');
 // This arm is deliberately unreachable under today's disabled policy.
 // It is wired to existing preparation/claim/readback owners for a future
 // separately authorized release, not enabled by this source package.
 const composition=await composeAuthorizedWorkDraftCreateCommand({...options,enabled:true});
 if(composition.state!=='composed')return result(composition.state);
 const command=composition.command;
 let used=false;
 const readers=workDraftReconciliationReaders({readback:()=>readAuthorizedAcceptedWorkDraftOrder({...options,enabled:true})});
 return advanceWorkCommerce({db,submissionId,nowMs:now(),now,
  authorizeStaff:async staffId=>{const p=await permission();return p.allowed&&p.staffId===staffId;},
  readDraftIntent:async()=>composition.binding,...readers,
  createDraft:async({draftIntent})=>{
   if(used)conflict();used=true;
   const p=await permission();if(!p.allowed||p.staffId!==access.staffId)throw Error('work_draft_dispatch_denied');
   verifyWorkAdminIdentity(await readWorkAdminQuery(sdk.admin,WORK_QUOTE_SHOP_QUERY,{}));
   const bound=await inspectBoundClaim(draftIntent);
   const final=await permission();if(!final.allowed||final.staffId!==access.staffId)throw Error('work_draft_dispatch_denied');
   verifyWorkDraftDispatchClaim({...bound,command,nowMs:now()});
   const controller=new AbortController();let timer;
   try{return await Promise.race([(async()=>{
    const response=await sdk.admin.graphql(command.query,{variables:JSON.parse(command.variables_json),tries:1,signal:controller.signal});
    const ack=await readWorkAdminJsonResponse(response,{signal:controller.signal});
    return readWorkDraftCreateAcknowledgment({command,result:ack});
   })(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('work_draft_create_unconfirmed'));},10000);})]);}
   finally{clearTimeout(timer);controller.abort();}
  },
 });
 async function inspectBoundClaim(draftIntent){
  // Retain the verified pre-claim lease. Never turn pending/recovery into
  // not-attempted preparation or reset/replace the durable operation.
  const bound=composition.binding;
  if(bound.intent.operation_id!==draftIntent.operation_id)conflict();
  try{
   const accepted=await readWorkAcceptedDraftSource({...options,now});
   return {accepted,bound};
  }catch(error){
   if(['work_agreement_acceptance_unverified','work_agreement_draft_conflict','work_agreement_stored_terms_changed','work_agreement_owner_unverified'].includes(error?.message))conflict();
   throw error;
  }
 }
}
