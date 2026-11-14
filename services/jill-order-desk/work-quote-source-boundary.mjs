// Private server composition only. No route, installed consumer or activation.
// Configuration and frozen snapshots come from server-owned modules, never a
// browser request body. The signed Google owner ledger remains source authority.
import {randomBytes} from 'node:crypto';
import {readWorkGoogleQaOwnerBinding} from './work-google-owner-binding.mjs';
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {publishWorkQuote,readOwnedWorkQuote,recordWorkQuoteDecision,reconcileWorkQuoteDecisionHistory} from './work-quote-agreement.mjs';
import {verifyWorkCustomerAccountSession} from '../../backend/customer-account-work-session.mjs';
import {projectOwnedWorkQuotePreview} from '../../shared/work-owned-quote-preview.mjs';
const deny=()=>{throw Error('work_quote_source_access_denied');};
const off=()=>Object.freeze({state:'not_enabled',can_publish:false,can_accept:false,
  can_invoice:false,can_create_order:false});

// This is the only proof-to-agreement mapping. No client hash or draft item
// fingerprint participates. The existing reader verifies signature, one-time
// challenge, shop, request, revision and receipt age before returning a proof.
async function canonicalSource({binding,submissionId,sourceRevision,now,makeNonce}){
  const proof=await readWorkGoogleQaOwnerBinding({
    ...binding,enabled:true,submissionId,sourceRevision,now,nonce:makeNonce(),
  });
  return Object.freeze({customer_gid:proof.owner_customer_gid,
    revision:proof.source_revision,sha256:proof.raw_payload_sha256});
}

export async function publishAuthorizedWorkQuote({
  enabled=false,request,authenticate,db,frozen,operationId,expectedRevision,
  sourceRevision=frozen?.terms?.source_revision,binding,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  if(enabled!==true)return off();
  // Preserve the exact reviewed revision/hash across every asynchronous step.
  const snapshot=structuredClone(frozen);
  const {session}=await authenticate.admin(request);
  const authorize=()=>readWorkMerchantPermission({db,session,action:'requests.write'});
  const permission=await authorize();
  if(!permission.allowed||permission.role!=='owner'||
    permission.staffId!==snapshot?.staffId)deny();
  return publishWorkQuote({db,frozen:snapshot,operationId,expectedRevision,now,
    readAuthorizedSource:async({submissionId,staffId})=>{
      if(staffId!==permission.staffId)deny();
      const source=await canonicalSource({binding,submissionId,sourceRevision,now,makeNonce});
      // Proof lookup can outlive a session or a revoked grant. Recheck the
      // existing boundary immediately before the repository may write.
      const current=await authorize();
      if(!current.allowed||current.role!=='owner'||current.staffId!==staffId)deny();
      return source;
    },
  });
}

// A per-call closure, not another session/cache. Token proof and canonical
// ownership are checked again after every outstanding private source request.
function customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce}){
  const authorization=request?.headers?.get('authorization');
  if(typeof authorization!=='string'||!authorization.startsWith('Bearer '))deny();
  const token=authorization.slice(7);
  const verify=()=>verifyWorkCustomerAccountSession(token,{appSecret,now});
  const identity=verify();
  return {identity,verify,readOwnedSource:async({submissionId:requested,customerGid})=>{
    if(requested!==submissionId||customerGid!==identity.customerGid)deny();
    const source=await canonicalSource({binding,submissionId,sourceRevision,now,makeNonce});
    verify();
    if(source.customer_gid!==customerGid)deny();
    return source;
  }};
}
export async function readAuthenticatedWorkQuote({
  enabled=false,request,appSecret,db,submissionId,sourceRevision,binding,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  if(enabled!==true)return off();
  const context=customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce});
  const result=await readOwnedWorkQuote({db,submissionId,...context,nowMs:now(),now});
  context.verify();
  return projectOwnedWorkQuotePreview(result);
}
export async function recordAuthenticatedWorkQuoteDecision({
  enabled=false,request,appSecret,db,submissionId,sourceRevision,binding,
  decision,operationId,revision,hash,currency,totalCents,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  if(enabled!==true)return off();
  if(currency!=='USD'||!Number.isSafeInteger(totalCents)||totalCents<0||totalCents>100000000)deny();
  const context=customerBoundary({request,appSecret,submissionId,sourceRevision,binding,now,makeNonce});
  const checkedNow=()=>{context.verify();return now();};
  const receipt=await recordWorkQuoteDecision({db,submissionId,...context,decision,operationId,revision,hash,
    expectedTerms:{currency,total_cents:totalCents},nowMs:checkedNow(),now:checkedNow});
  context.verify();
  return receipt;
}

// HQ source composition, still OFF/no route. Projection requires a separate
// explicit project=true; ordinary read-model reconciliation performs no append.
export async function reconcileAuthorizedWorkQuoteDecisionHistory({
  enabled=false,request,authenticate,db,submissionId,quoteRevision,operationId,
  sourceRevision,binding,transport,secret,project=false,
  now=Date.now,makeNonce=()=>randomBytes(24).toString('base64url'),
}={}){
  if(enabled!==true)return off();
  const {session}=await authenticate.admin(request);
  const authorize=async()=>{
    const access=await readWorkMerchantPermission({db,session,action:project===true?'requests.write':'requests.read'});
    if(!access.allowed||access.role!=='owner')deny();
  };
  await authorize();
  const result=await reconcileWorkQuoteDecisionHistory({enabled:true,db,submissionId,quoteRevision,
    operationId,transport,secret,project,now,makeNonce,
    readAuthorizedSource:async()=>{
      const source=await canonicalSource({binding,submissionId,sourceRevision,now,makeNonce});
      await authorize();return source;
    },
  });
  await authorize();
  return result;
}
