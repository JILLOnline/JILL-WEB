/* SOURCE ONLY. Not registered in doPost. WORK flag absent/default OFF.
 * Projects a trusted immutable D1 decision receipt to CustomOrderEvents using
 * the EXISTING owner/intake/event ledger and append helpers. No mail, booking,
 * calendar, commerce, new sheets or separate decision store.
 */
function jillWorkQuoteDecisionHistory_(request) {
  const fields=['shop','submission_id','operation_id','customer_gid','quote_revision',
    'quote_hash','source_revision','source_sha256','decision','expected_revision'];
  const keys=fields.concat(['mode','timestamp','nonce','signature']);
  const p=request||{}, props=PropertiesService.getScriptProperties();
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true||
    props.getProperty('JILL_WORK_QUOTE_DECISION_HISTORY_ENABLED')!=='true')return null;
  const secret=String(props.getProperty('JILL_CUSTOM_ORDER_GATEWAY_SECRET')||'');
  const now=Date.now();
  if(secret.length<32||Object.keys(p).length!==keys.length||
    !keys.every(function(k){return Object.prototype.hasOwnProperty.call(p,k);})||
    p.shop!=='jill-work.myshopify.com'||
    !/^[A-Za-z0-9._:-]{8,128}$/.test(p.submission_id||'')||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(p.operation_id||'')||
    !/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(p.customer_gid||'')||
    !/^[a-f0-9]{64}$/.test(p.quote_hash||'')||!/^[a-f0-9]{64}$/.test(p.source_sha256||'')||
    ['quote_revision','source_revision','expected_revision'].some(function(k){
      return !Number.isSafeInteger(p[k])||p[k]<1||p[k]>100;})||
    p.source_revision>p.expected_revision||
    ['accept','request_changes','decline'].indexOf(p.decision)<0||
    ['project','ack','receipt'].indexOf(p.mode)<0||
    !Number.isSafeInteger(p.timestamp)||Math.abs(now-p.timestamp)>60000||
    !/^[A-Za-z0-9_-]{32}$/.test(p.nonce||'')||
    !/^[a-f0-9]{64}$/.test(p.signature||''))return null;
  const hmac=function(parts){return Utilities.computeHmacSha256Signature(JSON.stringify(parts),secret)
    .map(function(v){return ('0'+((v+256)%256).toString(16)).slice(-2);}).join('');};
  if(!constantTimeEqual_(p.signature,hmac(['quote_decision_history_request_v1']
    .concat(fields.map(function(k){return p[k];}),[p.mode,p.timestamp,p.nonce]))))return null;
  const result=function(state,revision){
    const out={};fields.forEach(function(k){out[k]=p[k];});
    out.mode=p.mode;out.nonce=p.nonce;out.verified_at_ms=Date.now();
    out.state=state;out.event_revision=revision||0;
    out.signature=hmac(['quote_decision_history_response_v1']
      .concat(fields.map(function(k){return p[k];}),[p.mode,p.nonce,out.verified_at_ms,state,out.event_revision]));
    return out;
  };
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))return result('unavailable');
  try {
    const ss=SpreadsheetApp.openById(JILL.SHEET_ID);
    const owners=jillWorkHqReadOnlySheet_(ss,JILL_CUSTOM_OWNER_SHEET,JILL_CUSTOM_OWNER_HEADERS);
    const intake=jillWorkHqReadOnlySheet_(ss,JILL.SHEET_NAME,HEADERS);
    const events=jillWorkHqReadOnlySheet_(ss,JILL_CUSTOM_WORKFLOW.EVENTS_SHEET,JILL_CUSTOM_WORKFLOW.HEADERS);
    const ownerCount=owners.getLastRow()-1,intakeCount=intake.getLastRow()-1,eventCount=events.getLastRow()-1;
    if(ownerCount<1||ownerCount>5000||intakeCount<1||intakeCount>50||eventCount<1||eventCount>500)
      return result('unavailable');
    const owned=owners.getRange(2,1,ownerCount,4).getValues().filter(function(r){return String(r[0])===p.submission_id;});
    if(owned.length!==1||String(owned[0][1])!==p.customer_gid||String(owned[0][2])!==p.source_sha256)
      return result('unavailable');
    const originals=intake.getRange(2,1,intakeCount,HEADERS.length).getValues().filter(function(r){
      return String(r[HEADERS.indexOf('submission_id')])===p.submission_id;});
    if(originals.length!==1)return result('unavailable');
    const original=originals[0],raw=String(original[HEADERS.indexOf('raw_payload')]||'');
    if(!raw||raw.length>262144||jillCustomOrderOwnerHash_(raw)!==p.source_sha256)return result('unavailable');
    const payload=JSON.parse(raw),submitted=new Date(original[HEADERS.indexOf('submitted_at')]);
    if(payload.version!==1||payload.operation!=='custom_order.submit'||payload.submission_id!==p.submission_id||
      !Number.isFinite(submitted.getTime())||submitted.getTime()!==new Date(payload.submitted_at).getTime())
      return result('unavailable');
    const history=jillCustomOrderEventsFor_(events,p.submission_id);
    if(!history.length||p.source_revision>history.length||history.some(function(event){
      return JILL_CUSTOM_WORKFLOW.INTERNAL.indexOf(event.internal_status)<0;
    }))return result('unavailable');
    const metadata=JSON.stringify({version:1,kind:'quote_decision',quote_revision:p.quote_revision,
      quote_hash:p.quote_hash,customer_gid:p.customer_gid,source_revision:p.source_revision,
      source_sha256:p.source_sha256,decision:p.decision});
    const note='Quote revision '+p.quote_revision+': '+
      ({accept:'accepted',request_changes:'changes requested',decline:'declined'})[p.decision]+'.';
    const actor='shopify:WORK:customer:'+p.customer_gid.split('/').pop();
    const operations=events.getRange(2,1,eventCount,JILL_CUSTOM_WORKFLOW.HEADERS.length).getValues()
      .filter(function(r){return String(r[0])===p.operation_id;});
    if(operations.length){
      const found=history.filter(function(e){return e.event_id===p.operation_id;});
      if(operations.length!==1||found.length!==1||found[0].actor!==actor||
        found[0].source!=='customer_reply_v1'||found[0].internal_note!==metadata||found[0].public_note!==note)
        return result('conflicting');
      return result('present',found[0].revision);
    }
    const sameRevision=history.some(function(event){
      if(event.source!=='customer_reply_v1'||!event.internal_note)return false;
      let info;try{info=JSON.parse(event.internal_note);}catch(_error){return false;}
      return info.version===1&&info.kind==='quote_decision'&&info.quote_revision===p.quote_revision;
    });
    if(sameRevision)return result('conflicting');
    if(p.mode!=='project')return result('missing');
    if(history.length!==p.expected_revision||history.length>=100)return result('stale');
    const last=history[history.length-1];
    // Existing customer-response projection renders this fixed note with the
    // correct customer author. Structured agreement proof stays private.
    jillCustomOrderAppendEvent_(events,{event_id:p.operation_id,submission_id:p.submission_id,
      revision:history.length+1,customer_status:last.customer_status,internal_status:last.internal_status,
      public_note:note,internal_note:metadata,evidence_ref:'',actor:actor,
      occurred_at:new Date().toISOString(),source:'customer_reply_v1'});
    return result('present',history.length+1);
  }catch(_error){return result('unavailable');}
  finally{lock.releaseLock();}
}
