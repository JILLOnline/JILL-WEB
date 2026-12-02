import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
import {hasEmptyHttpBody} from './empty-http-body.mjs';

// Portable Shopify App Proxy handler; deploy behind a real Shopify
// authenticate.public.appProxy request verifier. NEVER use this module
// directly on an unauthenticated public HTTP route.
//
// The proxy authenticates a SHOP, not a customer. A guest order receipt
// never proves account ownership; do not expose customer history here.
const MAX_BYTES=256*1024;
const REQUEST_ID=/^[A-Za-z0-9._:-]{8,128}$/;
const STORE=/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const BACKEND=/^https:\/\/script\.google\.com\/macros\/s\/AKfycb[A-Za-z0-9_-]+\/exec$/;

// Only fixed categories reach private Worker diagnostics. Never print Google
// response bodies, customer contacts, submission IDs, secret material or HMACs.
const UPSTREAM_REJECT_CATEGORY=Object.freeze({
  invalid_email:'contact_validation',
  invalid_source:'source_validation',
  gateway_required:'gateway_authentication',
  submission_conflict:'immutable_request_conflict',
  owner_conflict:'account_ownership_conflict',
  owner_not_enabled:'account_ownership_unavailable',
});
export function classifyCustomOrderUpstreamRejection(result) {
  if(result?.ok!==false || result?.error?.retryable!==false) return 'unclassified';
  const code=result?.error?.code;
  if(typeof code!=='string')return 'unclassified';
  return Object.hasOwn(UPSTREAM_REJECT_CATEGORY,code)
    ? UPSTREAM_REJECT_CATEGORY[code] : 'unclassified';
}

export function receiptSignature({action,id,timestamp,rawPayload='',secret,ownerGid=''}) {
  if (!['submit','receipt','customer_list'].includes(action) ||
      !REQUEST_ID.test(String(id)) || !/^[0-9]{13}$/.test(String(timestamp)) ||
      typeof secret!=='string' || secret.length<32) {
    throw new Error('Invalid Custom Order gateway signature input.');
  }
  if(ownerGid && (action!=='submit' ||
      !/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(ownerGid))) {
    throw new Error('Invalid signed Custom Order owner.');
  }
  // For authenticated submissions, bind the trusted Shopify customer ID
  // into the Google HMAC. The unowned v1 guest signature is unchanged.
  const signedParts=[action,id,String(timestamp),rawPayload];
  if(ownerGid)signedParts.push(ownerGid);
  return createHmac('sha256',secret)
    .update(signedParts.join('\n'),'utf8').digest('hex');
}

function validEventRequest(raw,params) {
  const date=raw.planning?.event_date;
  const parsed=typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(date+'T00:00:00Z') : null;
  if(!parsed||!Number.isFinite(parsed.getTime())||
     parsed.toISOString().slice(0,10)!==date||params.get('event_date')!==date||
     params.get('products')||params.get('fulfillment')||params.get('date_needed')||
     raw.planning.fulfillment||raw.planning.date_needed||raw.planning.address||
     !Array.isArray(raw.reference_ids)||raw.reference_ids.length||
     !Array.isArray(raw.request_attributes)||raw.request_attributes.length>8)return false;
  const limits={request_type:12,event_occasion:120,event_date:10,event_location:120,
    event_guest_count:5,budget:24,priority:24,notes:5000};
  const attrs=new Map();
  for(const entry of raw.request_attributes){
    if(!entry||!Object.hasOwn(limits,entry.id)||attrs.has(entry.id)||
       typeof entry.label!=='string'||entry.label.length>200||
       typeof entry.value!=='string'||!entry.value.trim()||
       entry.value.length>limits[entry.id])return false;
    attrs.set(entry.id,entry.value);
  }
  const guests=attrs.get('event_guest_count');
  return attrs.get('request_type')==='Event'&&attrs.has('event_occasion')&&
    attrs.get('event_date')===date&&
    (guests===undefined||(/^[1-9][0-9]*$/.test(guests)&&Number(guests)<=10000));
}

export function validateCustomOrderPayload(formBody) {
  if(typeof formBody!=='string' || Buffer.byteLength(formBody,'utf8')>MAX_BYTES)
    throw new Error('Custom Order payload exceeds the size limit.');
  const params=new URLSearchParams(formBody);
  const unique=new Set();
  for(const [key] of params) {
    if(unique.has(key))throw new Error('Duplicate Custom Order fields are not allowed.');
    // All internal Google and Shopify account identity fields belong to
    // the gateway AFTER signed app-proxy authentication, never the form.
    if(/^jill_order_/i.test(key) ||
       ['logged_in_customer_id','owner_gid','customer_id'].includes(key))
      throw new Error('Reserved Custom Order authentication field.');
    unique.add(key);
  }
  if(params.get('source')!=='JILL custom order' ||
      !REQUEST_ID.test(params.get('submission_id')||'') ||
      !params.get('raw_payload') ||
      typeof params.get('email')!=='string') {
    throw new Error('Incomplete Custom Order submission.');
  }
  let raw;
  try {raw=JSON.parse(params.get('raw_payload'));}
  catch {throw new Error('Invalid Custom Order request envelope.');}
  const type=raw?.request_type;
  if(!raw || typeof raw!=='object' || Array.isArray(raw) ||
      raw.version!==1 || raw.operation!=='custom_order.submit' ||
      raw.submission_id!==params.get('submission_id') ||
      raw.submitted_at!==params.get('submitted_at') ||
      raw.customer?.email?.toLowerCase()!==params.get('email')?.toLowerCase() ||
      (type!==undefined&&type!=='custom_order'&&type!=='event') ||
      (raw.account_session_expected!==undefined&&raw.account_session_expected!==true) ||
      !Array.isArray(raw.items) || raw.items.length>500 ||
      (type==='event' ? raw.items.length!==0||!validEventRequest(raw,params) : raw.items.length===0)) {
    throw new Error('Custom Order request envelope does not match the submission.');
  }
  if(type!==undefined&&
     (typeof raw.customer?.name!=='string'||!raw.customer.name.trim()||
      raw.customer.name.length>200||raw.customer.name!==params.get('name')||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.customer.email)||raw.customer.email.length>254))
    throw new Error('Invalid request contact.');
  return {params,id:params.get('submission_id'),requestType:type,accountSessionExpected:raw.account_session_expected===true};
}

const response=(status,body)=>new Response(JSON.stringify(body),{
  status,
  headers:{'content-type':'application/json; charset=utf-8',
    'cache-control':'no-store','x-content-type-options':'nosniff'},
});
const failure=(status,code,retryable=false)=>response(status,{
  version:1,operation:'custom_order.submit.result',ok:false,
  error:{code,message:retryable
    ? 'Your request could not be confirmed. Retry with the same request ID.'
    : 'Your request could not be accepted. Check your details and try again.',
    retryable},
});

// Owner-only, read-only WORK diagnostic. The local Owner proves possession
// of the existing QA signing key before this Worker contacts Google. The
// domain-separated challenge is never accepted as a submission signature.
const DIAGNOSTIC_NONCE=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export function gatewayDiagnosticSignature({secret,timestamp,nonce}) {
  if(typeof secret!=='string'||secret.length<32||
     !/^[0-9]{13}$/.test(String(timestamp))||!DIAGNOSTIC_NONCE.test(nonce||''))
    throw new Error('Invalid WORK gateway diagnostic challenge.');
  return createHmac('sha256',secret)
    .update(`work_gateway_diagnostic\n${timestamp}\n${nonce}`,'utf8')
    .digest('hex');
}

export async function handleCustomOrderGatewayDiagnostic({
  request,receiptSecret,appsScriptEndpoint,rateLimit,
  backendFetch=fetch,now=Date.now,uuid=randomUUID,
}) {
  const deny=()=>response(403,{ok:false,code:'diagnostic_denied'});
  if(request?.method!=='POST'||
     !BACKEND.test(appsScriptEndpoint||'')||
     typeof receiptSecret!=='string'||receiptSecret.length<32||
     typeof rateLimit!=='function'||typeof backendFetch!=='function')
    return deny();
  const timestamp=request.headers.get('x-jill-qa-diagnostic-ts');
  const nonce=request.headers.get('x-jill-qa-diagnostic-nonce');
  const signature=request.headers.get('x-jill-qa-diagnostic-signature');
  if(![null,'0'].includes(request.headers.get('content-length'))||
     !/^[0-9]{13}$/.test(timestamp||'')||
     Math.abs(now()-Number(timestamp))>60000||
     !DIAGNOSTIC_NONCE.test(nonce||'')||
     !/^[a-f0-9]{64}$/.test(signature||''))return deny();
  const expected=gatewayDiagnosticSignature({
    secret:receiptSecret,timestamp,nonce,
  });
  if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(expected,'hex')))
    return deny();
  // Node's omitted body reaches workerd HTTP as a zero-byte stream with
  // Content-Length: 0. Authenticate first; reject actual bytes, not streams.
  if(!await hasEmptyHttpBody(request)||Math.abs(now()-Number(timestamp))>60000)
    return deny();
  let permitted=false;
  try{permitted=await rateLimit();}catch{}
  if(permitted!==true)return response(429,{ok:false,code:'diagnostic_rate_limited'});
  const challenge=uuid();
  const id='jill:qa-gateway-diagnostic:'+challenge;
  if(!REQUEST_ID.test(id)||!DIAGNOSTIC_NONCE.test(challenge))
    return response(503,{ok:false,code:'diagnostic_unverified'});
  const receipt=new URLSearchParams({
    jill_order_receipt:'1',submission_id:id,
    jill_order_gateway_ts:String(now()),
  });
  receipt.set('jill_order_gateway_sig',receiptSignature({
    action:'receipt',id,timestamp:receipt.get('jill_order_gateway_ts'),
    secret:receiptSecret,
  }));
  let result;
  try{result=await readBackendResult(backendFetch,appsScriptEndpoint,receipt,2048);}
  catch{return response(503,{ok:false,code:'diagnostic_unverified'});}
  if(result?.version===1&&result.operation==='custom_order.receipt.result'&&
     result.ok===false&&result.error?.code==='receipt_not_found'&&
     result.error.retryable===true)
    return response(200,{ok:true,code:'gateway_google_signature_verified',
      order_created:false});
  return response(503,{ok:false,code:'diagnostic_unverified'});
}

export async function readBackendResult(backendFetch,url,body,maxBytes=8192) {
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>131072)
    throw new Error('Invalid backend response limit.');
  const result=await backendFetch(url,{
    method:'POST',body,
    headers:{'content-type':'application/x-www-form-urlencoded;charset=UTF-8',
      'accept':'application/json'},
    redirect:'follow',
    signal:AbortSignal.timeout(20000),
  });
  if(!result || !result.ok)throw new Error('Google backend unavailable.');
  const bytes=await result.text();
  if(bytes.length>maxBytes)throw new Error('Invalid backend response size.');
  try{return JSON.parse(bytes);}
  catch{throw new Error('Backend returned no verified JSON result.');}
}

/**
 * @param {{
 * request: Request,
 * authenticateProxy: (request: Request) => Promise<{shop:string}>,
 * rateLimit: ({shop:string,request:Request}) => Promise<boolean>,
 * allowedOrigins: string[],
 * backendFetch?: typeof fetch,
 * expectedShop:string, appsScriptEndpoint:string, receiptSecret:string,
 * now?:()=>number
 * }} args
 */
export async function handleCustomOrderProxy(args) {
  if(typeof args?.authenticateProxy!=='function' ||
      typeof args?.rateLimit!=='function' ||
      !Array.isArray(args?.allowedOrigins) || !args.allowedOrigins.length ||
      args.allowedOrigins.some(origin=>{
        try {return new URL(origin).origin!==origin || !origin.startsWith('https://');}
        catch{return true;}
      }) ||
      typeof args?.backendFetch!=='function' && args?.backendFetch!==undefined ||
      typeof args?.receiptSecret!=='string' || args.receiptSecret.length<32 ||
      !STORE.test(args.expectedShop||'') ||
      !BACKEND.test(args.appsScriptEndpoint||'')) {
    throw new Error('Custom Order gateway missing secure configuration.');
  }
  const {request,authenticateProxy,expectedShop,appsScriptEndpoint,receiptSecret}=args;
  const backendFetch=args.backendFetch||fetch,now=args.now||Date.now;
  if(request.method!=='POST')return failure(405,'method_not_allowed');
  let auth;
  try {auth=await authenticateProxy(request);}
  catch{return failure(401,'unauthenticated_proxy');}
  if(!auth || auth.shop!==expectedShop)return failure(403,'wrong_shop');
  if(!args.allowedOrigins.includes(request.headers.get('origin')))
    return failure(403,'invalid_origin');
  let permitted=false;
  try {permitted=await args.rateLimit({shop:auth.shop,request});}
  catch{return failure(503,'rate_limit_unavailable',true);}
  if(permitted!==true)return failure(429,'rate_limited',true);
  const size=Number(request.headers.get('content-length')||0);
  if(!Number.isFinite(size)||size<0||size>MAX_BYTES)
    return failure(413,'payload_too_large');
  let submitted;
  try {submitted=validateCustomOrderPayload(await request.text());}
  catch{return failure(400,'invalid_submission');}
  const {params,id}=submitted;
  if(submitted.requestType==='event'&&expectedShop!=='jill-work.myshopify.com')
    return failure(400,'invalid_submission');
  const timestamp=String(now());
  // Shopify's signed app proxy authenticates the shop and may supply a
  // logged-in customer number. Never use a form customer_id or email as
  // proof of account ownership. The guest/anonymous case remains unowned.
  let ownerGid='';
  if(auth.loggedInCustomerId!==null && auth.loggedInCustomerId!==undefined &&
     auth.loggedInCustomerId!=='') {
    const numeric=String(auth.loggedInCustomerId);
    if(!/^[1-9][0-9]*$/.test(numeric))
      return failure(401,'unauthenticated_proxy');
    ownerGid='gid://shopify/Customer/'+numeric;
  }
  if(submitted.accountSessionExpected&&!ownerGid)return failure(401,'customer_session_required');
  const signed=new URLSearchParams(params);
  if(ownerGid)signed.set('jill_order_owner_gid',ownerGid);
  signed.set('jill_order_gateway_ts',timestamp);
  signed.set('jill_order_gateway_sig',receiptSignature({
    action:'submit',id,timestamp,
    rawPayload:params.get('raw_payload'),secret:receiptSecret,ownerGid,
  }));
  let result;
  try {result=await readBackendResult(backendFetch,appsScriptEndpoint,signed);}
  catch{return failure(503,'receipt_unconfirmed',true);}
  if(result?.operation!=='custom_order.submit.result' ||
      result.ok!==true || result.submission_id!==id ||
      result.status!=='received') {
    if(result?.ok===false && result?.error?.retryable===false) {
      const category=classifyCustomOrderUpstreamRejection(result);
      // No user-supplied payload or request identifier can enter this line.
      console.warn('WORK Custom Order upstream rejection category: '+category);
      return failure(409,'upstream_rejected');
    }
    return failure(503,'receipt_unconfirmed',true);
  }
  const receipt=new URLSearchParams({
    jill_order_receipt:'1',
    submission_id:id,
    jill_order_gateway_ts:String(now()),
  });
  receipt.set('jill_order_gateway_sig',receiptSignature({
    action:'receipt',id,
    timestamp:receipt.get('jill_order_gateway_ts'),
    secret:receiptSecret,
  }));
  let confirmation;
  try {confirmation=await readBackendResult(backendFetch,appsScriptEndpoint,receipt);}
  catch{return failure(503,'receipt_unconfirmed',true);}
  if(confirmation?.operation!=='custom_order.receipt.result' ||
      confirmation.ok!==true || confirmation.submission_id!==id ||
      confirmation.status!=='received' || confirmation.revision!==1) {
    return failure(503,'receipt_unconfirmed',true);
  }
  return response(200,{
    version:1,operation:'custom_order.submit.result',
    ok:true,submission_id:id,duplicate:Boolean(result.duplicate),
    status:'received',verified:true,
  });
}
