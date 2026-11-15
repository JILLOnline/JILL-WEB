// Private source-only Shopify command owner. No client, endpoint or dispatch.
import {agreementHash,verifyWorkDraftIntentBinding} from './work-quote-agreement.mjs';
import {prepareAcceptedWorkDraftCalculation,workDraftOrderCorrelation} from './work-quote-commerce-handoff.mjs';

// A schema-validated document, not a dispatch function. No SDK mutation call
// exists in this owner. Future dispatch needs separate policy/release approval.
export const WORK_DRAFT_ORDER_CREATE=`mutation JillWorkDraftCreate($input: DraftOrderInput!) {
  draftOrderCreate(input: $input) {
    draftOrder { id customer { id } customAttributes { key value } tags }
    userErrors { field message }
  }
}`;
function boundCreateCommand({accepted,binding}){
  const native=prepareAcceptedWorkDraftCalculation({accepted});
  const stamp=workDraftOrderCorrelation({accepted});
  // Copy only canonical native input + fixed stamp, never a caller's extra
  // variables/notes. Taxes remain native; exact expected tax is in quote hash.
  const input={...structuredClone(native.variables.input),
    customAttributes:stamp.customAttributes.map(a=>({...a})),tags:[stamp.tag]};
  const command=Object.freeze({shop:accepted.terms.shop,submission_id:accepted.terms.submission_id,
    operation_id:accepted.operationId,quote_revision:accepted.terms.revision,quote_hash:accepted.hash,
    input_sha256:native.input_sha256,address_sha256:native.address_sha256,
    valid_until_ms:binding.valid_until_ms,query:WORK_DRAFT_ORDER_CREATE,
    create_input_sha256:agreementHash({shop:accepted.terms.shop,operation_id:accepted.operationId,input}),
    variables_json:JSON.stringify({input}),dispatch_enabled:false});
  return command;
}
// Integrity only, not fresh-create eligibility or dispatch authorization.
export function verifyWorkDraftCreateCommandIntegrity({accepted,bound,command,nowMs=Date.now()}={}){
  const binding=verifyWorkDraftIntentBinding({bound,terms:accepted.terms,hash:accepted.hash,
    operationId:accepted.operationId,nowMs});
  const expected=boundCreateCommand({accepted,binding});
  if(!command||Object.keys(expected).some(key=>command[key]!==expected[key]))throw Error('work_draft_command_changed');
  return true;
}
export function composeWorkDraftCreateCommand({accepted,bound,nowMs=Date.now()}={}){
  const held=state=>Object.freeze({state,command:null,dispatch_enabled:false,
    can_create_order:false,can_invoice:false,can_charge_customer:false,can_book_event:false});
  try{
    if(!['accepted_pending_event','event_confirmed'].includes(accepted.commerceState))return held('conflicting');
    const verified=verifyWorkDraftIntentBinding({bound,terms:accepted.terms,hash:accepted.hash,
      operationId:accepted.operationId,nowMs});
    const command=boundCreateCommand({accepted,binding:verified});
    return Object.freeze({state:'composed',command,dispatch_enabled:false,
      can_create_order:false,can_invoice:false,can_charge_customer:false,can_book_event:false});
  }catch{return held('conflicting');}
}

// Next handoff: authenticated SDK ACK → observed ID only. Even valid ACKs
// require the existing concrete readback; partial/error ACKs spend no new ID
// and must keep the original claim in reconciliation, never trigger a retry.
export function readWorkDraftCreateAcknowledgment({command,result}={}){
  const deny=()=>{throw Error('work_draft_create_unconfirmed');};
  try{
    if(command?.query!==WORK_DRAFT_ORDER_CREATE||command.dispatch_enabled!==false||
      Buffer.byteLength(JSON.stringify(result),'utf8')>65536)deny();
    const variables=JSON.parse(command.variables_json),input=variables.input;
    if(Object.keys(variables).length!==1||!input||
      agreementHash({shop:command.shop,operation_id:command.operation_id,input})!==command.create_input_sha256)deny();
    const {customAttributes,tags,...native}=input;
    if(agreementHash({shop:command.shop,input:native})!==command.input_sha256)deny();
    if(result?.errors!==undefined&&(!Array.isArray(result.errors)||result.errors.length))deny();
    const payload=result?.data?.draftOrderCreate,draft=payload?.draftOrder;
    if(!Array.isArray(payload?.userErrors)||payload.userErrors.length||
      !/^gid:\/\/shopify\/DraftOrder\/[1-9][0-9]*$/.test(draft?.id||'')||
      draft.customer?.id!==native.purchasingEntity.customerId||
      !Array.isArray(draft.tags)||draft.tags.length>250||tags.some(tag=>!draft.tags.includes(tag))||
      !Array.isArray(draft.customAttributes)||draft.customAttributes.length>32||
      new Set(draft.customAttributes.map(a=>a?.key)).size!==draft.customAttributes.length||
      customAttributes.some(expected=>!draft.customAttributes.some(a=>a?.key===expected.key&&a.value===expected.value)))deny();
    return Object.freeze({id:draft.id,operation_id:command.operation_id,acknowledged:true,
      confirmed:false,requires_readback:true,can_invoice:false,can_charge_customer:false,can_book_event:false});
  }catch{deny();}
}
