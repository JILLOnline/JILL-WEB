/* SOURCE ONLY. No doPost registration, no enabled property by default.
 * Uses existing Submissions, CustomOrderOwners, CustomOrderEvents and lock.
 * Requires existing read-only sheet/header helpers and owner/event helpers.
 * Never modifies legacy product guest binding, Rewards, mail or calendars.
 */
function jillWorkEventInquiry_(request) {
 const p=request||{},props=PropertiesService.getScriptProperties();
 if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true||props.getProperty('JILL_WORK_EVENT_INTAKE_ENABLED')!=='true')return null;
 const secret=String(props.getProperty('JILL_CUSTOM_ORDER_GATEWAY_SECRET')||''),now=Date.now(),claimTtlMs=7*24*60*60*1000;
 const fields=['action','mode','shop','request_id','operation_id','actor','customer_gid','payload_json','claim_sha256','claim_ttl_ms','timestamp','nonce'];
 const hex=function(bytes){return bytes.map(function(v){return ('0'+((v+256)%256).toString(16)).slice(-2);}).join('');};
 const mac=function(domain,value,keys){return hex(Utilities.computeHmacSha256Signature(domain+'\n'+JSON.stringify(keys.map(function(k){return value[k];})),secret));};
 if(secret.length<32||Object.keys(p).length!==fields.length+1||!fields.concat(['signature']).every(function(k){return Object.prototype.hasOwnProperty.call(p,k);})||
  p.shop!=='jill-work.myshopify.com'||!/^jill:event:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(p.request_id||'')||
  !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(p.operation_id||'')||
  ['submit','claim','read'].indexOf(p.action)<0||['receipt','execute'].indexOf(p.mode)<0||
  ['guest','customer','merchant'].indexOf(p.actor)<0||
  (p.actor==='customer'?!/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(p.customer_gid||''):p.customer_gid!=='')||
  (p.action==='claim'&&p.actor!=='customer')||(p.action==='read'&&p.actor==='guest')||
  (p.action==='submit'&&p.actor==='merchant')||
  typeof p.payload_json!=='string'||p.payload_json.length>12000||
  (p.action==='read'?p.claim_sha256!=='':!/^[a-f0-9]{64}$/.test(p.claim_sha256||''))||
  !Number.isSafeInteger(p.claim_ttl_ms)||(p.action==='submit'?p.claim_ttl_ms!==claimTtlMs:p.claim_ttl_ms!==0)||
  !Number.isSafeInteger(p.timestamp)||Math.abs(now-p.timestamp)>120000||!/^[A-Za-z0-9_-]{32}$/.test(p.nonce||'')||
  !constantTimeEqual_(p.signature,mac('jill_work_event_command_v1',p,fields)))return null;
 const result=function(state,record,history,owner,revision){
  const r={version:1,operation:'event_service.receipt',state:state,shop:p.shop,request_id:p.request_id,operation_id:p.operation_id,
   input_sha256:record?record.intake.input_sha256:null,record_sha256:record?jillCustomOrderOwnerHash_(JSON.stringify(record)):null,
   owner_customer_gid:owner||null,source_revision:revision||0,issued_at_ms:now,nonce:p.nonce,inquiry:state==='present'&&record?record.request:null};
  const keys=['version','operation','state','shop','request_id','operation_id','input_sha256','record_sha256','owner_customer_gid','source_revision','issued_at_ms','nonce','inquiry'];
  r.signature=mac('jill_work_event_receipt_v1',r,keys);return r;
 };
 const lock=LockService.getScriptLock();if(!lock.tryLock(5000))return result('unavailable');
 try {
  const ss=SpreadsheetApp.openById(JILL.SHEET_ID);
  const intake=jillWorkHqReadOnlySheet_(ss,JILL.SHEET_NAME,HEADERS);
  const owners=jillWorkHqReadOnlySheet_(ss,JILL_CUSTOM_OWNER_SHEET,JILL_CUSTOM_OWNER_HEADERS);
  const events=jillWorkHqReadOnlySheet_(ss,JILL_CUSTOM_WORKFLOW.EVENTS_SHEET,JILL_CUSTOM_WORKFLOW.HEADERS);
  if(intake.getLastRow()>51||events.getLastRow()>501||owners.getLastRow()>5001)return result('unavailable');
  const originals=intake.getLastRow()<2?[]:intake.getRange(2,1,intake.getLastRow()-1,HEADERS.length).getValues().filter(function(row){return String(row[HEADERS.indexOf('submission_id')])===p.request_id;});
  if(originals.length>1)return result('conflicting');
  let record=null;
  if(originals.length){
   record=JSON.parse(String(originals[0][HEADERS.indexOf('raw_payload')]));
   if(record.version!==1||record.operation!=='event_service.submit'||record.submission_id!==p.request_id||!record.intake)return result('conflicting');
   if(jillCustomOrderOwnerHash_(JSON.stringify(record.request))!==record.intake.input_sha256)return result('conflicting');
  }
  let history=jillCustomOrderEventsFor_(events,p.request_id);
  const all=events.getLastRow()<2?[]:events.getRange(2,1,events.getLastRow()-1,JILL_CUSTOM_WORKFLOW.HEADERS.length).getValues();
  const operations=all.filter(function(r){return String(r[0])===p.operation_id;});
  if(operations.length>1||operations.some(function(r){return String(r[1])!==p.request_id;}))return result('conflicting');
  const ownerRows=jillCustomOrderOwnerRows_(owners).filter(function(r){return r.id===p.request_id;});
  if(ownerRows.length>1)return result('conflicting');
  let owner=ownerRows[0]||null;
  if(owner&&(!record||owner.hash!==jillCustomOrderOwnerHash_(JSON.stringify(record))))return result('conflicting');
  const received=function(){return history.filter(function(e){return e.event_id===record.intake.operation_id&&e.source==='event_service_intake_v1';});};
  if(p.action==='submit'){
   const input=JSON.parse(p.payload_json);
   // Full date/venue/service validation belongs to the authenticated Node
   // adapter. Browser traffic cannot invoke this signed-source function.
   if(input.version!==1||input.request_kind!=='event_service'||input.request_id!==p.request_id||input.operation_id!==p.operation_id)return result('conflicting');
   const inputHash=jillCustomOrderOwnerHash_(p.payload_json);
   if(record&&(record.intake.input_sha256!==inputHash||record.intake.claim_sha256!==p.claim_sha256||record.intake.owner_gid!==p.customer_gid||record.intake.operation_id!==p.operation_id))return result('conflicting');
   if(!record&&p.mode==='receipt')return result('missing');
   if(!record){
    const issuedAtMs=Date.now(); // Authoritative issuance after acquiring the source lock.
    record={version:1,operation:'event_service.submit',submission_id:p.request_id,submitted_at:new Date(issuedAtMs).toISOString(),request:input,
     intake:{operation_id:p.operation_id,input_sha256:inputHash,claim_sha256:p.claim_sha256,issued_at_ms:issuedAtMs,expires_at_ms:issuedAtMs+claimTtlMs,owner_gid:p.customer_gid}};
    const raw=JSON.stringify(record);
    saveSubmission_(intake,{submission_id:p.request_id,submitted_at:record.submitted_at,raw_payload:raw,source:'JILL event service',status:'received',name:input.contact.name,email:input.contact.email});
   }
   if(record.intake.owner_gid&&!owner){
    if(p.mode==='receipt')return result('missing');
    jillCustomOrderOwnerBind_(p.request_id,record.intake.owner_gid,JSON.stringify(record),false);owner={gid:record.intake.owner_gid};
   }
   const existing=received();
   if(existing.length>1)return result('conflicting');
   if(existing.length){const proof=JSON.parse(existing[0].internal_note);if(proof.input_sha256!==inputHash||proof.record_sha256!==jillCustomOrderOwnerHash_(JSON.stringify(record)))return result('conflicting');}
   if(!existing.length){
    if(p.mode==='receipt')return result('missing');
    if(history.length)return result('conflicting');
    jillCustomOrderAppendEvent_(events,{event_id:p.operation_id,submission_id:p.request_id,revision:1,customer_status:'received',internal_status:'new',
     public_note:'',internal_note:JSON.stringify({version:1,kind:'event_service_intake',input_sha256:inputHash,record_sha256:jillCustomOrderOwnerHash_(JSON.stringify(record))}),evidence_ref:'',actor:p.customer_gid?'shopify:WORK:customer:'+p.customer_gid.split('/').pop():'gateway:WORK:guest',occurred_at:record.submitted_at,source:'event_service_intake_v1'});
   }
   // Submission replay does not expose a guest inquiry's subsequently bound owner.
   return result('received',record,history,record.intake.owner_gid,1);
  }
  if(!record||received().length!==1)return result('unavailable');
  const originalProof=JSON.parse(received()[0].internal_note);
  if(originalProof.input_sha256!==record.intake.input_sha256||originalProof.record_sha256!==jillCustomOrderOwnerHash_(JSON.stringify(record)))return result('conflicting');
  if(p.action==='read'){
   if(p.actor==='customer'&&owner?.gid!==p.customer_gid)return result('unavailable');
   return result('present',record,history,owner?.gid,history.length);
  }
  if(record.intake.owner_gid||!constantTimeEqual_(p.claim_sha256,record.intake.claim_sha256))return result('claim_unverified');
  // No source row is rewritten on retry or expiry. Preserve an older shorter
  // deadline; legacy server submitted_at is the issuance proof when needed.
  const submittedAt=Date.parse(record.submitted_at),issuedAt=record.intake.issued_at_ms===undefined?submittedAt:record.intake.issued_at_ms;
  if(!Number.isSafeInteger(issuedAt)||issuedAt!==submittedAt||!Number.isSafeInteger(record.intake.expires_at_ms)||record.intake.expires_at_ms<=issuedAt)return result('claim_unverified');
  const deadline=Math.min(record.intake.expires_at_ms,issuedAt+claimTtlMs),claimAtMs=Date.now();
  const claims=history.filter(function(e){return e.source==='event_guest_claim_v1';});
  if(claims.length>1)return result('conflicting');
  if(claims.length){
   const prior=claims[0],info=JSON.parse(prior.internal_note);
   if(prior.event_id!==p.operation_id||info.customer_gid!==p.customer_gid||info.claim_sha256!==p.claim_sha256)return result('claim_unverified');
   const occurred=Date.parse(prior.occurred_at);if(!Number.isFinite(occurred)||occurred<issuedAt||occurred>=deadline)return result('claim_unverified');
  }else{
   if(owner||claimAtMs>=deadline)return result('claim_unverified');
   if(p.mode==='receipt')return result('missing');
   if(history.length>=100)return result('unavailable');
   // Persist exact claim receipt BEFORE ownership attachment. If the second
   // write is interrupted, only this account/operation may complete it.
   jillCustomOrderAppendEvent_(events,{event_id:p.operation_id,submission_id:p.request_id,revision:history.length+1,customer_status:history[history.length-1].customer_status,internal_status:history[history.length-1].internal_status,
    public_note:'',internal_note:JSON.stringify({version:1,kind:'event_guest_claim',customer_gid:p.customer_gid,claim_sha256:p.claim_sha256}),evidence_ref:'',actor:'shopify:WORK:customer:'+p.customer_gid.split('/').pop(),occurred_at:new Date(claimAtMs).toISOString(),source:'event_guest_claim_v1'});
   history=jillCustomOrderEventsFor_(events,p.request_id);
  }
  if(owner&&owner.gid!==p.customer_gid)return result('claim_unverified');
  if(!owner){
   if(p.mode==='receipt')return result('missing');
   // Explicit event-only claim. Do not weaken product OwnerBind duplicate/guest rules.
   owners.appendRow([p.request_id,p.customer_gid,jillCustomOrderOwnerHash_(JSON.stringify(record)),new Date(now).toISOString()]);SpreadsheetApp.flush();
   owner={gid:p.customer_gid};
  }
  const committed=history.filter(function(e){return e.event_id===p.operation_id&&e.source==='event_guest_claim_v1';});
  if(committed.length!==1)return result('unavailable');
  return result('claimed',record,history,owner.gid,committed[0].revision);
 }catch(_error){return result('unavailable');}
 finally{lock.releaseLock();}
}
