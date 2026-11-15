// Internal WORK agreement repository/orchestrator. No HTTP ingress and no
// Shopify API credentials here. Runtime adapters/activation need separate
// owner/session/scope, canonical-event and actual Shopify read-back proof.
import {createHash} from 'node:crypto';
import {exchangeWorkQuoteDecisionHistory,exchangeWorkQuoteAuthorityEvidence} from './work-quote-decision-history.mjs';
import {projectOwnedWorkQuotePreview} from '../../shared/work-owned-quote-preview.mjs';
import {projectWorkQuoteDecisionHistory} from './work-quote-preflight-view.mjs';
const SHOP='jill-work.myshopify.com';
const ID=/^[A-Za-z0-9._:-]{8,128}$/;
const HASH=/^[a-f0-9]{64}$/;
const GID=/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const deny=code=>{throw Error('work_agreement_'+code);};
const integer=(n,max=100000000)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function stable(value){
  if(value===null||typeof value==='string'||typeof value==='boolean')return JSON.stringify(value);
  if(typeof value==='number'&&Number.isSafeInteger(value))return String(value);
  if(Array.isArray(value))return '['+value.map(stable).join(',')+']';
  if(value&&Object.getPrototypeOf(value)===Object.prototype)
    return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}';
  deny('invalid_terms');
}
export const agreementHash=value=>createHash('sha256').update(stable(value)).digest('hex');
// One normalized address shape is shared by calculation, immutable terms and
// Shopify read-back. It is private data, never telemetry or a default-address lookup.
export function normalizeWorkQuoteAddress(value){
  const fields=['address1','address2','city','provinceCode','zip','countryCode','firstName','lastName'];
  if(!value||Object.getPrototypeOf(value)!==Object.prototype||
    Object.keys(value).some(k=>!fields.includes(k)))deny('invalid_address');
  const address=Object.fromEntries(fields.map(k=>[k,value[k]??'']));
  if(Object.values(address).some(x=>typeof x!=='string'||x.length>255||/[\x00-\x1f\x7f]/.test(x))||
    !address.address1.trim()||!address.city.trim()||!address.zip.trim()||
    !/^[A-Z]{2}$/.test(address.countryCode))deny('invalid_address');
  return address;
}
function key(submissionId,operationId){
  if(!ID.test(submissionId||'')||!UUID.test(operationId||''))deny('invalid_key');
}
// calculation is supplied by the trusted Shopify adapter, NEVER browser totals.
export function freezeWorkQuote({submissionId,revision,source,calculation,
  expiresAtMs,nowMs,staffId}={}){
  if(!ID.test(submissionId||'')||!integer(revision,100)||revision<1||
    !GID.test(source?.customer_gid)||!integer(source?.revision,100)||source.revision<1||
    !HASH.test(source?.sha256)||!Number.isSafeInteger(nowMs)||
    !Number.isSafeInteger(expiresAtMs)||expiresAtMs<=nowMs||expiresAtMs>nowMs+7*86400000||
    !/^[1-9][0-9]*$/.test(staffId||''))deny('invalid_publication');
  const c=calculation;
  if(c?.shop!==SHOP||c.customer_gid!==source.customer_gid||c.currency!=='USD'||
    !HASH.test(c.input_sha256)||!HASH.test(c.address_sha256)||
    !Number.isSafeInteger(c.calculated_at_ms)||nowMs-c.calculated_at_ms<0||
    nowMs-c.calculated_at_ms>30000||!Array.isArray(c.lines)||
    c.lines.length<1||c.lines.length>20||
    !['pickup','shipping'].includes(c.fulfillment))deny('calculation_unverified');
  const address=normalizeWorkQuoteAddress(c.address);
  if(agreementHash(address)!==c.address_sha256||typeof c.shipping_title!=='string'||
    !c.shipping_title.trim()||c.shipping_title.length>255||/[\x00-\x1f\x7f]/.test(c.shipping_title))
    deny('delivery_unverified');
  const lines=c.lines.map(line=>{
    if(!/^gid:\/\/shopify\/ProductVariant\/[1-9][0-9]*$/.test(line.variant_id)||
      !integer(line.quantity,999)||line.quantity<1||!integer(line.subtotal_cents)||
      typeof line.options!=='string'||line.options.length>500)deny('invalid_line');
    return {variant_id:line.variant_id,quantity:line.quantity,
      subtotal_cents:line.subtotal_cents,options:line.options};
  });
  if(new Set(lines.map(x=>x.variant_id)).size!==lines.length)deny('duplicate_variant');
  const totals={items_cents:lines.reduce((sum,x)=>sum+x.subtotal_cents,0),
    shipping_cents:c.shipping_cents,tax_cents:c.tax_cents,
    discount_cents:c.discount_cents,total_cents:c.total_cents};
  if(Object.values(totals).some(x=>!integer(x))||
    totals.items_cents+totals.shipping_cents+totals.tax_cents-totals.discount_cents!==totals.total_cents)
    deny('calculation_total_mismatch');
  let reward=null;
  if(c.reward){
    const r=c.reward;
    if(!ID.test(r.reservation_id)||typeof r.code!=='string'||!/^[A-Za-z0-9_-]{4,80}$/.test(r.code)||
      !integer(r.discount_cents)||r.discount_cents!==totals.discount_cents||
      !['v13','universal_v1'].includes(r.policy))deny('reward_unverified');
    reward={reservation_id:r.reservation_id,code:r.code,discount_cents:r.discount_cents,policy:r.policy};
  }
  if(!reward&&totals.discount_cents!==0)deny('reward_unverified');
  const terms={version:2,shop:SHOP,submission_id:submissionId,revision,
    customer_gid:source.customer_gid,source_revision:source.revision,
    source_sha256:source.sha256,currency:'USD',lines,totals,reward,
    fulfillment:c.fulfillment,address,shipping_title:c.shipping_title,address_sha256:c.address_sha256,
    calculation_input_sha256:c.input_sha256,expires_at_ms:expiresAtMs};
  const json=stable(terms);if(Buffer.byteLength(json)>25000)deny('terms_too_large');
  return {terms,json,hash:agreementHash(terms),staffId,nowMs};
}
const first=(db,sql,...values)=>db.prepare(sql).bind(...values).first();
// Server-owned callback MUST reverify the current online Owner/grant and read
// the canonical signed source. Never wire it to browser-supplied source data.
// No HTTP consumer is registered; publication remains separately gated OFF.
export async function publishWorkQuote({db,frozen,operationId,expectedRevision,
  readAuthorizedSource,now=Date.now}={}){
  // Detach before any await: delayed callers cannot mutate the checked payload.
  frozen=structuredClone(frozen);
  const t=frozen.terms;key(t.submission_id,operationId);
  if(t.version!==2||!integer(expectedRevision,99)||t.revision!==expectedRevision+1||
    agreementHash(JSON.parse(frozen.json))!==frozen.hash||
    agreementHash(t)!==frozen.hash)deny('publication_changed');
  if(typeof readAuthorizedSource!=='function'||
    !/^[1-9][0-9]*$/.test(frozen.staffId||''))deny('publication_unauthorized');
  const source=structuredClone(await readAuthorizedSource({submissionId:t.submission_id,staffId:frozen.staffId}));
  if(source?.customer_gid!==t.customer_gid||!HASH.test(source.sha256)||
    !integer(source.revision,100)||source.revision<1)deny('publication_unauthorized');
  if(source.sha256!==t.source_sha256)deny('publication_source_changed');
  const previous=await first(db,'SELECT * FROM jill_work_quote_publications WHERE shop=? AND operation_id=?',SHOP,operationId);
  if(previous){if(previous.quote_sha256!==frozen.hash||previous.submission_id!==t.submission_id)deny('operation_conflict');return {revision:previous.revision,hash:previous.quote_sha256};}
  // A confirmed exact-operation retry returns its immutable receipt even if
  // the source has since advanced; it never moves the current head backwards.
  if(source.revision!==t.source_revision||source.sha256!==t.source_sha256)
    deny('publication_source_changed');
  const nowMs=now();
  if(!Number.isSafeInteger(nowMs)||!Number.isSafeInteger(frozen.nowMs)||nowMs<frozen.nowMs||
    nowMs-frozen.nowMs>30000||t.expires_at_ms<=nowMs)deny('publication_expired');
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO jill_work_quote_heads VALUES (?,?,0,?)').bind(SHOP,t.submission_id,''),
    db.prepare('UPDATE jill_work_quote_heads SET revision=?,operation_id=? WHERE shop=? AND submission_id=? AND revision=? AND NOT EXISTS (SELECT 1 FROM jill_work_quote_acceptances WHERE shop=? AND submission_id=?) AND NOT EXISTS (SELECT 1 FROM jill_work_quote_publications WHERE shop=? AND operation_id=?)')
      .bind(t.revision,operationId,SHOP,t.submission_id,expectedRevision,SHOP,t.submission_id,SHOP,operationId),
    db.prepare('INSERT INTO jill_work_quote_publications SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM jill_work_quote_heads WHERE shop=? AND submission_id=? AND operation_id=? AND revision=?) ON CONFLICT(shop,operation_id) DO NOTHING')
      .bind(SHOP,t.submission_id,t.revision,operationId,t.customer_gid,t.source_revision,
        t.source_sha256,frozen.hash,frozen.json,frozen.staffId,frozen.nowMs,t.expires_at_ms,
        SHOP,t.submission_id,operationId,t.revision),
  ]);
  const saved=await first(db,'SELECT submission_id,revision,quote_sha256 FROM jill_work_quote_publications WHERE shop=? AND operation_id=?',SHOP,operationId);
  if(saved?.quote_sha256!==frozen.hash||saved.submission_id!==t.submission_id||saved.revision!==t.revision)deny('publication_revision_changed');
  return {revision:t.revision,hash:frozen.hash};
}
function verifiedStoredTerms(row,submissionId,customerGid){
  const t=JSON.parse(row.terms_json);
  if(t.version!==2||agreementHash(t)!==row.quote_sha256||t.shop!==SHOP||
    t.submission_id!==submissionId||t.customer_gid!==customerGid||t.revision!==row.revision||
    t.source_revision!==row.source_revision||t.source_sha256!==row.source_sha256||
    t.expires_at_ms!==row.expires_at_ms||agreementHash(normalizeWorkQuoteAddress(t.address))!==t.address_sha256)
    deny('stored_terms_changed');
  return t;
}
// Identity must already be verified by the existing account boundary. The
// canonical Google owner/hash read precedes D1; failures propagate, never zero.
export async function readOwnedWorkQuote({db,submissionId,identity,readOwnedSource,nowMs=Date.now(),now=()=>nowMs}={}){
  if(!ID.test(submissionId||'')||identity?.shop!==SHOP||!GID.test(identity.customerGid)||
    !Number.isSafeInteger(nowMs)||nowMs<1)deny('unauthorized');
  const source=await readOwnedSource({submissionId,customerGid:identity.customerGid});
  if(source?.customer_gid!==identity.customerGid||!HASH.test(source.sha256)||
    !integer(source.revision,100)||source.revision<1)deny('owner_unverified');
  const row=await first(db,`SELECT p.*,a.operation_id AS accepted_operation_id,
    d.operation_id AS decision_operation_id,d.decision AS customer_decision
    FROM jill_work_quote_publications p JOIN jill_work_quote_heads h
    ON p.shop=h.shop AND p.submission_id=h.submission_id AND p.revision=h.revision
    LEFT JOIN jill_work_quote_acceptances a ON a.shop=p.shop AND a.submission_id=p.submission_id
    LEFT JOIN jill_work_quote_decisions d ON d.shop=p.shop AND d.submission_id=p.submission_id
    AND d.quote_revision=p.revision AND d.customer_gid=p.customer_gid AND d.quote_sha256=p.quote_sha256
    WHERE p.shop=? AND p.submission_id=? AND p.customer_gid=?`,SHOP,submissionId,identity.customerGid);
  if(!row)return {state:'no_quote',quote:null};
  const t=verifiedStoredTerms(row,submissionId,identity.customerGid);
  if(source.sha256!==t.source_sha256||(!row.accepted_operation_id&&
    (source.revision<t.source_revision||(!row.decision_operation_id&&source.revision!==t.source_revision))))
    return {state:'source_changed',quote:null};
  // Explicit customer projection: no staff IDs, owner/source fingerprints,
  // reservation IDs, coupon codes, raw intake or internal notes.
  const quote={revision:t.revision,hash:row.quote_sha256,currency:t.currency,
    lines:t.lines,totals:t.totals,fulfillment:t.fulfillment,address:t.address,
    shipping_title:t.shipping_title,expires_at_ms:t.expires_at_ms};
  const observedNow=now();
  if(!Number.isSafeInteger(observedNow)||observedNow<nowMs)deny('unauthorized');
  const decision=row.decision_operation_id?{kind:row.customer_decision,
    operation_id:row.decision_operation_id,revision:t.revision,hash:row.quote_sha256}:null;
  if(decision&&(!['accept','request_changes','decline'].includes(decision.kind)||
    !UUID.test(decision.operation_id)))deny('stored_terms_changed');
  return {state:row.accepted_operation_id?'accepted':t.expires_at_ms<=observedNow?'expired':'available',
    quote,...(decision?{decision}:{})};
}
// One decision receipt per immutable quote revision. Acceptance retains its
// existing accepted-terms link/outbox; other decisions never create commerce.
export async function recordWorkQuoteDecision({db,submissionId,operationId,revision,hash,
  decision,identity,readOwnedSource,expectedTerms,nowMs=Date.now(),now=()=>nowMs}={}){
  key(submissionId,operationId);
  if(!['accept','request_changes','decline'].includes(decision)||
    identity?.shop!==SHOP||!GID.test(identity.customerGid)||!HASH.test(hash)||
    !integer(revision,100)||revision<1||!Number.isSafeInteger(nowMs)||nowMs<1)deny('unauthorized');
  const source=await readOwnedSource({submissionId,customerGid:identity.customerGid});
  if(source?.customer_gid!==identity.customerGid||!HASH.test(source.sha256)||
    !integer(source.revision,100)||source.revision<1)deny('owner_unverified');
  const publication=await first(db,'SELECT * FROM jill_work_quote_publications WHERE shop=? AND submission_id=? AND revision=? AND customer_gid=?',
    SHOP,submissionId,revision,identity.customerGid);
  if(!publication)deny('stale_or_expired_quote');
  const terms=verifiedStoredTerms(publication,submissionId,identity.customerGid);
  if(source.sha256!==terms.source_sha256)deny('stale_or_expired_quote');
  if(expectedTerms&&(expectedTerms.currency!==terms.currency||
    expectedTerms.total_cents!==terms.totals.total_cents))deny('decision_terms_changed');
  const existing=await first(db,`SELECT * FROM jill_work_quote_decisions
    WHERE shop=? AND ((submission_id=? AND quote_revision=?) OR operation_id=?)`,
    SHOP,submissionId,revision,operationId);
  const matches=row=>row?.customer_gid===identity.customerGid&&row.submission_id===submissionId&&
    row.quote_revision===revision&&row.quote_sha256===hash&&
    row.operation_id===operationId&&row.decision===decision;
  const receipt=duplicate=>({operation_id:operationId,decision,
    state:decision==='accept'?'processing':'recorded',duplicate});
  if(existing){if(!matches(existing))deny('acceptance_conflict');return receipt(true);}
  const observedNow=now();
  if(!Number.isSafeInteger(observedNow)||observedNow<nowMs)deny('unauthorized');
  const statements=[db.prepare(`INSERT INTO jill_work_quote_decisions
      SELECT p.shop,p.submission_id,p.revision,p.quote_sha256,p.customer_gid,?,?,?
      FROM jill_work_quote_publications p JOIN jill_work_quote_heads h
      ON p.shop=h.shop AND p.submission_id=h.submission_id AND p.revision=h.revision
      WHERE p.shop=? AND p.submission_id=? AND p.revision=? AND p.quote_sha256=?
      AND p.customer_gid=? AND p.source_revision=? AND p.source_sha256=? AND p.expires_at_ms>?
      AND json_extract(p.terms_json,'$.version')=2
      AND NOT EXISTS (SELECT 1 FROM jill_work_quote_acceptances WHERE shop=? AND submission_id=?)
      ON CONFLICT DO NOTHING`)
    .bind(operationId,decision,observedNow,SHOP,submissionId,revision,hash,
      identity.customerGid,source.revision,source.sha256,observedNow,SHOP,submissionId)];
  if(decision==='accept')statements.push(
    db.prepare(`INSERT INTO jill_work_quote_acceptances
      SELECT shop,submission_id,quote_revision,quote_sha256,customer_gid,operation_id,decided_at_ms
      FROM jill_work_quote_decisions WHERE shop=? AND submission_id=? AND quote_revision=?
      AND operation_id=? AND decision='accept' ON CONFLICT DO NOTHING`)
      .bind(SHOP,submissionId,revision,operationId),
    db.prepare(`INSERT INTO jill_work_commerce_intents
      SELECT shop,submission_id,operation_id,'accepted_pending_event',NULL
      FROM jill_work_quote_acceptances WHERE shop=? AND submission_id=? AND operation_id=?
      ON CONFLICT DO NOTHING`).bind(SHOP,submissionId,operationId));
  await db.batch(statements);
  const saved=await first(db,'SELECT * FROM jill_work_quote_decisions WHERE shop=? AND operation_id=?',SHOP,operationId);
  if(!matches(saved))deny('stale_or_expired_quote');
  return receipt(false);
}
export const acceptWorkQuote=options=>recordWorkQuoteDecision({...options,decision:'accept'});
// Durable decisions remain here; Google only projects their public history.
// No projection state is persisted locally: a remount must verify again.
export async function reconcileWorkQuoteDecisionHistory({enabled=false,db,submissionId,
  quoteRevision,operationId,readAuthorizedSource,transport,secret,project=false,
  now=Date.now,makeNonce}={}){
  const model=(state,extra={})=>projectWorkQuoteDecisionHistory({state,quote_revision:quoteRevision,...extra});
  if(enabled!==true)return model('not_enabled');
  if(!ID.test(submissionId||'')||!integer(quoteRevision,100)||quoteRevision<1||
    (operationId!==undefined&&!UUID.test(operationId)))return model('unavailable');
  let source,row,terms;
  try{
    source=await readAuthorizedSource({submissionId});
    if(!GID.test(source?.customer_gid)||!HASH.test(source.sha256)||
      !integer(source.revision,100)||source.revision<1)return model('unavailable');
    row=await first(db,`SELECT p.*,d.operation_id AS decision_operation_id,
      d.decision,d.customer_gid AS decision_customer_gid,d.quote_sha256 AS decision_hash
      FROM jill_work_quote_publications p LEFT JOIN jill_work_quote_decisions d
      ON d.shop=p.shop AND d.submission_id=p.submission_id AND d.quote_revision=p.revision
      WHERE p.shop=? AND p.submission_id=? AND p.revision=? AND p.customer_gid=?`,
      SHOP,submissionId,quoteRevision,source.customer_gid);
    if(!row)return model('unavailable');
    terms=verifiedStoredTerms(row,submissionId,source.customer_gid);
  }catch{return model('unavailable');}
  if(source.sha256!==terms.source_sha256)return model('conflicting');
  if(!row.decision_operation_id)return model('no_decision');
  const context={operation_id:row.decision_operation_id,decision:row.decision};
  if(!UUID.test(row.decision_operation_id)||!['accept','request_changes','decline'].includes(row.decision)||
    row.decision_customer_gid!==source.customer_gid||row.decision_hash!==row.quote_sha256||
    (operationId!==undefined&&row.decision_operation_id!==operationId))return model('conflicting');
  const command={shop:SHOP,submission_id:submissionId,operation_id:row.decision_operation_id,
    customer_gid:source.customer_gid,quote_revision:quoteRevision,quote_hash:row.quote_sha256,
    source_revision:terms.source_revision,source_sha256:terms.source_sha256,
    decision:row.decision,expected_revision:source.revision};
  const exchange=mode=>exchangeWorkQuoteDecisionHistory({command,mode,secret,transport,now,makeNonce});
  let state='pending',eventRevision;
  try{
    // A fresh read-only ACK query recovers a remounted operation's immutable
    // acknowledgment without appending; a separate readback is still required.
    const ack=await exchange(project===true?'project':'ack');
    const readback=await exchange('receipt');
    if([ack,readback].some(x=>x?.state==='conflicting'))state='conflicting';
    else if([ack,readback].some(x=>x?.state==='stale'))state='stale';
    else if([ack,readback].some(x=>x?.state==='unavailable'))state='unavailable';
    else if(ack?.state==='present'&&readback.state==='present'&&ack.event_revision===readback.event_revision){
      state='confirmed';eventRevision=readback.event_revision;
    }else if(ack?.state==='present'&&readback.state==='present')state='conflicting';
  }catch{state=project===true?'pending':'unavailable';}
  // Re-read the authoritative head after all callbacks. Never return an old
  // agreement's confirmation as the current HQ quote state.
  let head;
  try{head=await first(db,'SELECT revision FROM jill_work_quote_heads WHERE shop=? AND submission_id=?',SHOP,submissionId);}
  catch{return model('unavailable');}
  if(!head||!integer(head.revision,100)||head.revision<1)return model('unavailable');
  if(head.revision!==quoteRevision)state='stale';
  return model(state,{...context,current_revision:head.revision,event_revision:eventRevision});
}
// Private accepted-snapshot read for draft preparation. Signed history and
// verified merchant authority are composed by the existing source boundary.
export async function readAcceptedWorkQuoteForDraft({db,submissionId,revision,operationId,
  readAuthorizedSource,nowMs=Date.now()}={}){
  key(submissionId,operationId);
  if(!integer(revision,100)||revision<1)deny('acceptance_unverified');
  const source=await readAuthorizedSource({submissionId});
  if(!GID.test(source?.customer_gid)||!HASH.test(source.sha256)||
    !integer(source.revision,100)||source.revision<1)deny('owner_unverified');
  const row=await first(db,`SELECT p.*,i.state AS commerce_state,i.draft_gid,
    l.draft_gid AS linked_draft_gid,l.order_gid AS linked_order_gid,l.quote_sha256 AS linked_hash
    FROM jill_work_quote_publications p JOIN jill_work_quote_heads h
    ON p.shop=h.shop AND p.submission_id=h.submission_id AND p.revision=h.revision
    JOIN jill_work_quote_acceptances a ON a.shop=p.shop AND a.submission_id=p.submission_id
    AND a.quote_revision=p.revision AND a.quote_sha256=p.quote_sha256 AND a.customer_gid=p.customer_gid
    JOIN jill_work_quote_decisions d ON d.shop=a.shop AND d.submission_id=a.submission_id
    AND d.quote_revision=a.quote_revision AND d.quote_sha256=a.quote_sha256
    AND d.customer_gid=a.customer_gid AND d.operation_id=a.operation_id AND d.decision='accept'
    JOIN jill_work_commerce_intents i ON i.shop=a.shop AND i.submission_id=a.submission_id AND i.operation_id=a.operation_id
    LEFT JOIN jill_work_commerce_links l ON l.shop=p.shop AND l.submission_id=p.submission_id
    WHERE p.shop=? AND p.submission_id=? AND p.revision=? AND p.customer_gid=? AND a.operation_id=?`,
    SHOP,submissionId,revision,source.customer_gid,operationId);
  if(!row)deny('acceptance_unverified');
  const terms=verifiedStoredTerms(row,submissionId,source.customer_gid);
  if(source.sha256!==terms.source_sha256||source.revision<terms.source_revision)deny('owner_unverified');
  if(!['accepted_pending_event','event_confirmed','creating_draft','needs_reconciliation','draft_linked'].includes(row.commerce_state))
    deny('draft_conflict');
  if(!Number.isSafeInteger(nowMs)||
    (['accepted_pending_event','event_confirmed'].includes(row.commerce_state)&&terms.expires_at_ms<=nowMs))
    deny('stale_or_expired_quote');
  if(row.commerce_state==='draft_linked'&&(row.linked_draft_gid!==row.draft_gid||row.linked_hash!==row.quote_sha256||!/^gid:\/\/shopify\/DraftOrder\/[1-9][0-9]*$/.test(row.linked_draft_gid||'')))deny('draft_conflict');
  return {terms,hash:row.quote_sha256,staffId:row.staff_id,operationId,
    commerceState:row.commerce_state,draftGid:row.linked_draft_gid??row.draft_gid??null,orderGid:row.linked_order_gid??null};
}
// One binding validator shared by command composition and the atomic claim.
// Inputs are private canonical snapshots, never browser authorization claims.
export function verifyWorkDraftIntentBinding({bound,terms,hash,operationId,nowMs=Date.now()}={}){
  const intent=bound?.intent?Object.freeze(structuredClone(bound.intent)):null;
  const acceptance=bound?.acceptance?Object.freeze(structuredClone(bound.acceptance)):null;
  if(!Number.isSafeInteger(nowMs)||nowMs<1||terms?.shop!==SHOP||
    !ID.test(terms.submission_id||'')||!GID.test(terms.customer_gid||'')||
    !HASH.test(hash||'')||agreementHash(terms)!==hash||!UUID.test(operationId||'')||
    !HASH.test(terms.source_sha256||'')||!integer(terms.revision,100)||terms.revision<1||
    !integer(terms.source_revision,100)||terms.source_revision<1||
    !Number.isSafeInteger(terms.expires_at_ms))deny('draft_intent_unverified');
  if(bound?.state!=='not_attempted'||!intent||
    Object.keys(intent).some(k=>!['shop','submission_id','operation_id','quote_revision','quote_hash','customer_gid','input_sha256','address_sha256','shopify_input_json'].includes(k))||
    acceptance?.confirmed!==true||Object.keys(acceptance).some(k=>!['confirmed','submission_id','operation_id','quote_revision','quote_hash','customer_gid','source_revision','source_sha256','event_revision'].includes(k))||
    acceptance.operation_id!==operationId||
    acceptance.submission_id!==terms.submission_id||acceptance.quote_revision!==terms.revision||
    acceptance.quote_hash!==hash||acceptance.customer_gid!==terms.customer_gid||
    acceptance.source_sha256!==terms.source_sha256||acceptance.source_revision!==terms.source_revision||
    !Number.isSafeInteger(acceptance.event_revision)||acceptance.event_revision<=terms.source_revision||
    acceptance.event_revision>100||intent.shop!==SHOP||intent.submission_id!==terms.submission_id||
    intent.operation_id!==operationId||intent.quote_revision!==terms.revision||
    intent.quote_hash!==hash||intent.customer_gid!==terms.customer_gid||
    intent.input_sha256!==terms.calculation_input_sha256||
    intent.address_sha256!==terms.address_sha256||
    !Number.isSafeInteger(bound.valid_until_ms)||bound.valid_until_ms<=nowMs||
    agreementHash({shop:SHOP,input:JSON.parse(intent.shopify_input_json)})!==terms.calculation_input_sha256)
    deny('draft_intent_unverified');
  if(bound.valid_until_ms>terms.expires_at_ms||bound.valid_until_ms>nowMs+30000)deny('draft_intent_unverified');
  return Object.freeze({intent,acceptance,valid_until_ms:bound.valid_until_ms});
}
// One creation claim per request. A lost create response ALWAYS holds. Neither
// timeout nor a Shopify search returning zero is permission to create again.
export async function advanceWorkCommerce({db,submissionId,
  authorizeStaff,createDraft,readDraft,findDrafts,readDraftIntent,reconcileOnly=false,nowMs=Date.now(),now=()=>nowMs}={}){
  if(!ID.test(submissionId||''))deny('invalid_key');
  const intent=await first(db,'SELECT * FROM jill_work_commerce_intents WHERE shop=? AND submission_id=?',SHOP,submissionId);
  if(!intent)deny('acceptance_missing');
  if(intent.state==='quarantined')return {state:'quarantined'};
  const existing=await first(db,'SELECT * FROM jill_work_commerce_links WHERE shop=? AND submission_id=?',SHOP,submissionId);
  if(existing)return {state:'draft_linked',draft_gid:existing.draft_gid};
  const publication=await first(db,`SELECT p.* FROM jill_work_quote_publications p
    JOIN jill_work_quote_acceptances a ON p.shop=a.shop AND p.submission_id=a.submission_id
    AND p.revision=a.quote_revision WHERE p.shop=? AND p.submission_id=?`,SHOP,submissionId);
  const terms=JSON.parse(publication.terms_json);
  if(agreementHash(terms)!==publication.quote_sha256)deny('stored_terms_changed');
  if(!await authorizeStaff(publication.staff_id))deny('staff_revoked');
  let state=intent.state;
  // Expiry blocks a new external create, never read-back of an already claimed create.
  if(terms.expires_at_ms<=nowMs&&['accepted_pending_event','event_confirmed'].includes(state))
    return {state:'needs_reconciliation',reason:'quote_expired'};
  let draftIntent,draftValidUntil,boundAcceptance;
  // Fresh claims require verified signed acceptance and native preflight
  // before either event confirmation or the existing irreversible claim.
  if(['accepted_pending_event','event_confirmed'].includes(state)){
    if(reconcileOnly)return {state};
    if(typeof readDraftIntent!=='function')return {state,reason:'draft_intent_unverified'};
    try{
      const prepared=await readDraftIntent({submissionId,operationId:intent.operation_id,
        revision:publication.revision,hash:publication.quote_sha256});
      const verified=verifyWorkDraftIntentBinding({bound:prepared,terms,hash:publication.quote_sha256,
        operationId:intent.operation_id,nowMs:now()});
      draftIntent=verified.intent;draftValidUntil=verified.valid_until_ms;boundAcceptance=verified.acceptance;
    }catch{return {state,reason:'draft_intent_unverified'};}
  }
  if(state==='accepted_pending_event'){
    const event=boundAcceptance;
    if(event?.confirmed!==true||event.operation_id!==intent.operation_id||
      event.submission_id!==submissionId||event.quote_hash!==publication.quote_sha256)return {state};
    await db.prepare("UPDATE jill_work_commerce_intents SET state='event_confirmed' WHERE shop=? AND submission_id=? AND state='accepted_pending_event'").bind(SHOP,submissionId).run();
    state='event_confirmed';
  }
  let id=null;
  if(state==='event_confirmed'&&!reconcileOnly){
    if(terms.expires_at_ms<=now())return {state:'needs_reconciliation',reason:'quote_expired'};
    if(draftIntent&&draftValidUntil<=now())return {state:'event_confirmed',reason:'draft_intent_unverified'};
    const claimed=await db.prepare("UPDATE jill_work_commerce_intents SET state='creating_draft' WHERE shop=? AND submission_id=? AND state='event_confirmed'").bind(SHOP,submissionId).run();
    if(claimed.meta.changes!==1)return {state:'processing'};
    if(draftIntent&&(terms.expires_at_ms<=now()||draftValidUntil<=now())){
      await db.prepare("UPDATE jill_work_commerce_intents SET state='needs_reconciliation' WHERE shop=? AND submission_id=? AND state='creating_draft'").bind(SHOP,submissionId).run();
      return {state:'needs_reconciliation'};
    }
    try{id=(await createDraft({draftIntent,quoteHash:publication.quote_sha256,operationId:intent.operation_id})).id;}
    catch(error){
      if(error?.message==='work_draft_dispatch_conflict'){
        await db.prepare("UPDATE jill_work_commerce_intents SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,submissionId).run();
        return {state:'quarantined'};
      }
      await db.prepare("UPDATE jill_work_commerce_intents SET state='needs_reconciliation' WHERE shop=? AND submission_id=? AND state='creating_draft'").bind(SHOP,submissionId).run();
      return {state:'needs_reconciliation'};
    }
  }else if(['creating_draft','needs_reconciliation'].includes(state)){
    let candidates;
    try{candidates=intent.draft_gid?[{id:intent.draft_gid}]:
      await findDrafts({submissionId,quoteHash:publication.quote_sha256});}
    catch{return {state:'needs_reconciliation'};}
    if(!Array.isArray(candidates)||candidates.length!==1)return {state:'needs_reconciliation'};
    id=candidates[0].id;
  }else return {state};
  if(!/^gid:\/\/shopify\/DraftOrder\/[1-9][0-9]*$/.test(id||''))deny('invalid_draft_reference');
  // Store the observed external ID even if read-back fails, for recovery.
  await db.prepare("UPDATE jill_work_commerce_intents SET draft_gid=? WHERE shop=? AND submission_id=? AND (draft_gid IS NULL OR draft_gid=?)")
    .bind(id,SHOP,submissionId,id).run();
  const observed=await first(db,'SELECT draft_gid FROM jill_work_commerce_intents WHERE shop=? AND submission_id=?',SHOP,submissionId);
  if(observed?.draft_gid!==id){
    await db.prepare("UPDATE jill_work_commerce_intents SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,submissionId).run();
    return {state:'quarantined'};
  }
  let actual;
  try{actual=await readDraft(id);}catch(error){
    if(error?.message==='work_draft_read_mismatch'){
      await db.prepare("UPDATE jill_work_commerce_intents SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,submissionId).run();
      return {state:'quarantined'};
    }
    return {state:'needs_reconciliation'};
  }
  if(actual?.customer_gid!==terms.customer_gid||actual.quote_hash!==publication.quote_sha256||
    actual.submission_id!==submissionId||actual.operation_id!==intent.operation_id||
    actual.input_sha256!==terms.calculation_input_sha256||
    actual.address_sha256!==terms.address_sha256||actual.currency!==terms.currency||
    agreementHash(actual.address??null)!==agreementHash(terms.address)||
    actual.shipping_title!==terms.shipping_title||actual.fulfillment!==terms.fulfillment||
    agreementHash(actual.totals)!==agreementHash(terms.totals)||
    agreementHash(actual.lines)!==agreementHash(terms.lines)||
    agreementHash(actual.reward??null)!==agreementHash(terms.reward)){
    await db.prepare("UPDATE jill_work_commerce_intents SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,submissionId).run();
    return {state:'quarantined'};
  }
  await db.batch([
    db.prepare('INSERT INTO jill_work_commerce_links VALUES (?,?,?,?,?) ON CONFLICT(shop,submission_id) DO NOTHING').bind(SHOP,submissionId,id,null,publication.quote_sha256),
    db.prepare("UPDATE jill_work_commerce_intents SET state='draft_linked' WHERE shop=? AND submission_id=? AND state!='quarantined' AND EXISTS (SELECT 1 FROM jill_work_commerce_links WHERE shop=? AND submission_id=? AND draft_gid=? AND quote_sha256=?)").bind(SHOP,submissionId,SHOP,submissionId,id,publication.quote_sha256),
  ]);
  const linked=await first(db,'SELECT * FROM jill_work_commerce_links WHERE shop=? AND submission_id=?',SHOP,submissionId);
  const latest=await first(db,'SELECT state FROM jill_work_commerce_intents WHERE shop=? AND submission_id=?',SHOP,submissionId);
  if(linked?.draft_gid!==id||linked.quote_sha256!==publication.quote_sha256||latest?.state!=='draft_linked'){
    await db.prepare("UPDATE jill_work_commerce_intents SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,submissionId).run();
    return {state:'quarantined'};
  }
  return {state:'draft_linked',draft_gid:id};
}

export async function reconcileWorkOrder({db,submissionId,readDraft,readOrder,nowMs=Date.now()}={}){
  if(!ID.test(submissionId||'')||!Number.isSafeInteger(nowMs))return {state:'unavailable'};
  const quarantine=async()=>{
    await db.prepare("UPDATE jill_work_commerce_intents SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,submissionId).run();
    return {state:'quarantined'};
  };
  // Reuse the immutable publication and receipt owners; no financial/status
  // persistence. One joined read binds the current head, acceptance and link.
  const context=()=>first(db,`SELECT p.*,a.operation_id AS acceptance_operation,
    i.state AS commerce_state,i.operation_id AS intent_operation,i.draft_gid AS intent_draft,
    l.draft_gid AS linked_draft,l.order_gid AS linked_order,l.quote_sha256 AS linked_hash
    FROM jill_work_commerce_intents i
    JOIN jill_work_quote_acceptances a ON a.shop=i.shop AND a.submission_id=i.submission_id
    JOIN jill_work_quote_publications p ON p.shop=a.shop AND p.submission_id=a.submission_id
      AND p.revision=a.quote_revision AND p.quote_sha256=a.quote_sha256 AND p.customer_gid=a.customer_gid
    JOIN jill_work_quote_heads h ON h.shop=p.shop AND h.submission_id=p.submission_id AND h.revision=p.revision
    JOIN jill_work_commerce_links l ON l.shop=i.shop AND l.submission_id=i.submission_id
    WHERE i.shop=? AND i.submission_id=?`,SHOP,submissionId);
  const valid=row=>row&&row.commerce_state==='draft_linked'&&
    row.acceptance_operation===row.intent_operation&&row.linked_hash===row.quote_sha256&&
    row.intent_draft===row.linked_draft&&/^gid:\/\/shopify\/DraftOrder\/[1-9][0-9]*$/.test(row.linked_draft||'');
  try{
    const row=await context();
    if(row?.commerce_state==='quarantined')return {state:'quarantined'};
    if(!valid(row))return {state:'unavailable'};
    verifiedStoredTerms(row,submissionId,row.customer_gid);
    let draft,order;
    try{
      draft=await readDraft(row.linked_draft);
      if(!draft||draft.id!==row.linked_draft||!Object.hasOwn(draft,'order_gid'))return {state:'unavailable'};
      if(draft.order_gid!==null){
        if(!/^gid:\/\/shopify\/Order\/[1-9][0-9]*$/.test(draft.order_gid||''))return quarantine();
        order=await readOrder(draft.order_gid);
      }
    }catch(error){return error?.message==='work_order_read_conflict'?quarantine():{state:'unavailable'};}
    // Recheck all durable identities after callbacks, before any link change.
    const current=await context();
    if(current?.commerce_state==='quarantined')return {state:'quarantined'};
    if(!valid(current)||current.revision!==row.revision||current.quote_sha256!==row.quote_sha256||
      current.customer_gid!==row.customer_gid||current.acceptance_operation!==row.acceptance_operation||
      current.linked_draft!==row.linked_draft)return quarantine();
    if(draft.order_gid===null)return current.linked_order?quarantine():{state:'awaiting_shopify_checkout'};
    if(order?.id!==draft.order_gid||order.shop!==SHOP||order.draft_gid!==row.linked_draft||
      order.quote_revision!==row.revision||order.customer_gid!==row.customer_gid||
      order.submission_id!==submissionId||order.quote_hash!==row.quote_sha256||
      order.operation_id!==row.acceptance_operation||
      (current.linked_order&&current.linked_order!==order.id))return quarantine();
    // Never replace a different Order, or write after another callback changed
    // the current receipt/head/claim. Unique Order ownership remains in D1.
    try{await db.prepare(`UPDATE jill_work_commerce_links SET order_gid=?
      WHERE shop=? AND submission_id=? AND draft_gid=? AND quote_sha256=?
      AND (order_gid IS NULL OR order_gid=?)
      AND EXISTS (SELECT 1 FROM jill_work_commerce_intents i
        JOIN jill_work_quote_acceptances a ON a.shop=i.shop AND a.submission_id=i.submission_id
        JOIN jill_work_quote_heads h ON h.shop=a.shop AND h.submission_id=a.submission_id
        WHERE i.shop=? AND i.submission_id=? AND i.state='draft_linked' AND i.draft_gid=?
          AND i.operation_id=? AND a.operation_id=i.operation_id AND a.customer_gid=?
          AND a.quote_revision=? AND h.revision=a.quote_revision AND a.quote_sha256=?)`)
      .bind(order.id,SHOP,submissionId,row.linked_draft,row.quote_sha256,order.id,
        SHOP,submissionId,row.linked_draft,row.acceptance_operation,row.customer_gid,row.revision,row.quote_sha256).run();
    }catch(error){if(/UNIQUE constraint|SQLITE_CONSTRAINT/.test(error?.message||''))return quarantine();throw error;}
    const linked=await context();
    if(!valid(linked)||linked.linked_order!==order.id||linked.linked_draft!==row.linked_draft||
      linked.revision!==row.revision||linked.quote_sha256!==row.quote_sha256||
      linked.customer_gid!==row.customer_gid||linked.acceptance_operation!==row.acceptance_operation)return quarantine();
    return {state:'shopify_order_verified',order_gid:order.id,observed_at_ms:nowMs,
      financial_status:order.financial_status,fulfillment_status:order.fulfillment_status,
      cancelled_at:order.cancelled_at,fulfillments:order.fulfillments};
  }catch{return {state:'unavailable'};}
}

// Invoice eligibility/receipt belongs to this immutable agreement authority.
// No SDK mutation lives here. Native invoice proof is supplied only by the
// private authenticated reader, never a customer request or ACK alone.
export function prepareWorkInvoice({accepted,draft,staffId,nowMs=Date.now()}={}){
 const t=accepted?.terms,invoice=draft?.invoice;
 if(accepted?.commerceState!=='draft_linked'||accepted.orderGid||accepted.draftGid!==draft?.id||
   accepted.hash!==agreementHash(t)||draft?.customer_gid!==t.customer_gid||draft.submission_id!==t.submission_id||
   draft.quote_hash!==accepted.hash||draft.operation_id!==accepted.operationId||
   draft.input_sha256!==t.calculation_input_sha256||agreementHash(draft.totals)!==agreementHash(t.totals)||
   !/^[1-9][0-9]*$/.test(staffId||'')||!Number.isSafeInteger(nowMs)||t.expires_at_ms<=nowMs||
   invoice?.status!=='OPEN'||invoice.sent_at!==null||invoice.order_gid!==null||
   typeof invoice.recipient!=='string'||invoice.recipient.length>254||!/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(invoice.recipient))deny('invoice_ineligible');
 const input={shop:SHOP,submission_id:t.submission_id,quote_revision:t.revision,quote_hash:accepted.hash,
   acceptance_operation_id:accepted.operationId,draft_gid:draft.id,recipient:invoice.recipient,
   calculation_input_sha256:t.calculation_input_sha256,currency:t.currency,totals:t.totals};
 return Object.freeze({...input,input_sha256:agreementHash(input),staff_id:staffId,verified_at_ms:nowMs,dispatch_enabled:false});
}
export async function claimWorkInvoice({db,prepared,operationId,reviewedFingerprint,nowMs=Date.now()}={}){
 key(prepared?.submission_id,operationId);
 const {input_sha256,staff_id,verified_at_ms,dispatch_enabled,...input}=prepared;
 if(input.shop!==SHOP||input_sha256!==agreementHash(input)||reviewedFingerprint!==input_sha256||
   dispatch_enabled!==false||!Number.isSafeInteger(nowMs)||nowMs<verified_at_ms||nowMs-verified_at_ms>30000)deny('invoice_unverified');
 const old=await first(db,'SELECT * FROM jill_work_invoice_receipts WHERE shop=? AND submission_id=?',SHOP,input.submission_id);
 const matches=row=>row?.operation_id===operationId&&row.input_sha256===input_sha256&&row.draft_gid===input.draft_gid&&
   row.quote_revision===input.quote_revision&&row.quote_sha256===input.quote_hash&&row.acceptance_operation_id===input.acceptance_operation_id&&row.staff_id===staff_id;
 if(old){if(matches(old))return {state:old.state,claimed:false};
   await db.prepare("UPDATE jill_work_invoice_receipts SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,input.submission_id).run();
   return {state:'quarantined',claimed:false};}
 const row=await db.prepare(`INSERT INTO jill_work_invoice_receipts
   SELECT ?,?,?,?,?,?,?,?,?,?,NULL,'pending' WHERE EXISTS (
    SELECT 1 FROM jill_work_quote_acceptances a JOIN jill_work_quote_heads h
      ON h.shop=a.shop AND h.submission_id=a.submission_id AND h.revision=a.quote_revision
    JOIN jill_work_quote_publications p ON p.shop=a.shop AND p.submission_id=a.submission_id AND p.revision=a.quote_revision
    JOIN jill_work_commerce_links l ON l.shop=a.shop AND l.submission_id=a.submission_id
    JOIN jill_work_commerce_intents i ON i.shop=a.shop AND i.submission_id=a.submission_id
    WHERE a.shop=? AND a.submission_id=? AND a.operation_id=? AND a.quote_revision=? AND a.quote_sha256=?
      AND p.expires_at_ms>? AND l.draft_gid=? AND l.quote_sha256=a.quote_sha256 AND l.order_gid IS NULL
      AND i.state='draft_linked' AND i.operation_id=a.operation_id AND i.draft_gid=l.draft_gid)
   ON CONFLICT DO NOTHING`).bind(SHOP,input.submission_id,operationId,input.quote_revision,input.quote_hash,
   input.acceptance_operation_id,input.draft_gid,input_sha256,staff_id,nowMs,SHOP,input.submission_id,
   input.acceptance_operation_id,input.quote_revision,input.quote_hash,nowMs,input.draft_gid).run();
 const stored=await first(db,'SELECT * FROM jill_work_invoice_receipts WHERE shop=? AND submission_id=?',SHOP,input.submission_id);
 if(!stored)return {state:'unavailable',claimed:false};
 if(!matches(stored)){await db.prepare("UPDATE jill_work_invoice_receipts SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,input.submission_id).run();return {state:'quarantined',claimed:false};}
 return {state:stored.state,claimed:row.meta.changes===1};
}
export async function reconcileWorkInvoice({db,submissionId,operationId,ack=null,readInvoice}={}){
 key(submissionId,operationId);
 const load=()=>first(db,'SELECT * FROM jill_work_invoice_receipts WHERE shop=? AND submission_id=?',SHOP,submissionId);
 const quarantine=async()=>{await db.prepare("UPDATE jill_work_invoice_receipts SET state='quarantined' WHERE shop=? AND submission_id=?").bind(SHOP,submissionId).run();return {state:'quarantined'};};
 let row=await load();if(!row)return {state:'not_attempted'};if(row.state==='quarantined')return {state:'quarantined'};
 if(row.operation_id!==operationId)return quarantine();
 if(ack){
  if(ack.operation_id!==operationId||ack.draft_gid!==row.draft_gid||ack.input_sha256!==row.input_sha256||
     typeof ack.sent_at!=='string'||!Number.isFinite(Date.parse(ack.sent_at))||
     (row.ack_sent_at&&row.ack_sent_at!==ack.sent_at))return quarantine();
  await db.prepare(`UPDATE jill_work_invoice_receipts SET ack_sent_at=? WHERE shop=? AND submission_id=?
    AND operation_id=? AND state!='quarantined' AND (ack_sent_at IS NULL OR ack_sent_at=?)`)
    .bind(ack.sent_at,SHOP,submissionId,operationId,ack.sent_at).run();
 }
 let observed;try{observed=await readInvoice();}catch{return {state:'pending'};}
 row=await load();if(row.state==='quarantined')return {state:'quarantined'};
 if(ack&&row.ack_sent_at!==ack.sent_at)return quarantine();
 if(!observed||observed.state==='unavailable')return {state:'pending'};
 const accepted=observed.accepted,draft=observed.draft,t=accepted?.terms;
 if(observed.state!=='verified_match'||accepted.commerceState!=='draft_linked'||t.submission_id!==submissionId||
   t.revision!==row.quote_revision||accepted.hash!==row.quote_sha256||accepted.operationId!==row.acceptance_operation_id||
   draft.id!==row.draft_gid||draft.customer_gid!==t.customer_gid||draft.quote_hash!==accepted.hash)return quarantine();
 // ACK-free uncertain sends stay spent/pending even if Shopify says sent.
 if(!row.ack_sent_at)return {state:'pending'};
 const invoice=draft.invoice;
 if(invoice?.sent_at===null)return {state:'pending'};
 if(invoice?.sent_at!==row.ack_sent_at||!['INVOICE_SENT','COMPLETED'].includes(invoice.status))return quarantine();
 const original={shop:SHOP,submission_id:submissionId,quote_revision:t.revision,quote_hash:accepted.hash,
   acceptance_operation_id:accepted.operationId,draft_gid:draft.id,recipient:invoice.recipient,
   calculation_input_sha256:t.calculation_input_sha256,currency:t.currency,totals:t.totals};
 if(agreementHash(original)!==row.input_sha256)return quarantine();
 await db.prepare(`UPDATE jill_work_invoice_receipts SET state='confirmed' WHERE shop=? AND submission_id=?
   AND operation_id=? AND ack_sent_at=? AND state!='quarantined'
   AND EXISTS (SELECT 1 FROM jill_work_quote_heads h WHERE h.shop=? AND h.submission_id=? AND h.revision=?)`)
   .bind(SHOP,submissionId,operationId,row.ack_sent_at,SHOP,submissionId,row.quote_revision).run();
 const final=await load(),head=await first(db,'SELECT revision FROM jill_work_quote_heads WHERE shop=? AND submission_id=?',SHOP,submissionId);
 return final.state==='confirmed'&&final.operation_id===operationId&&head?.revision===row.quote_revision?{state:'confirmed'}:quarantine();
}
// Internal SDK ACK parser only. The returned observation is never confirmation.
export function readWorkInvoiceAcknowledgment({prepared,operationId,result}={}){
 key(prepared?.submission_id,operationId);
 const data=result?.data?.draftOrderInvoiceSend,draft=data?.draftOrder;
 if((result?.errors!==undefined&&(!Array.isArray(result.errors)||result.errors.length))||!Array.isArray(data?.userErrors)||data.userErrors.length||
   draft?.id!==prepared.draft_gid||typeof draft.invoiceSentAt!=='string'||!Number.isFinite(Date.parse(draft.invoiceSentAt)))deny('invoice_ack_unavailable');
 return Object.freeze({operation_id:operationId,draft_gid:draft.id,input_sha256:prepared.input_sha256,
   sent_at:draft.invoiceSentAt,confirmed:false});
}

// Immutable agreement-bound document/consent receipt query. A customer decision
// alone is NOT a document signature. Source execution is absent by default.
const eventEvidence=new WeakSet();
export async function readWorkEventAgreementEvidence({kind,binding,secret,transport,now=Date.now}={}){
 const r=await exchangeWorkQuoteAuthorityEvidence({kind,binding,secret,transport,now});
 if(r.state!=='present')return Object.freeze({state:r.state});
 const e=r.evidence,fields=['receipt_id','signer_subject','authorized_customer_gid','agreement_revision','agreement_hash','document_sha256','payment_terms_sha256','signed_at_ms',...(kind==='event_autopay_consent'?['amount_cents','currency','charge_at_ms','one_time','charge_state']:[]),...(e&&Object.hasOwn(e,'signer_authority')?['signer_authority']:[]),...(e&&Object.hasOwn(e,'payment_method_reference')?['payment_method_reference']:[])];
 if(!e||Object.keys(e).length!==fields.length||!fields.every(k=>Object.hasOwn(e,k))||typeof e.receipt_id!=='string'||e.receipt_id.length<8||e.receipt_id.length>128||typeof e.signer_subject!=='string'||e.signer_subject.length<3||e.signer_subject.length>128||e.authorized_customer_gid!==binding.customer_gid||e.agreement_revision!==binding.agreement_revision||e.agreement_hash!==binding.agreement_hash||e.document_sha256!==binding.document_sha256||e.payment_terms_sha256!==binding.payment_terms_sha256||!Number.isSafeInteger(e.signed_at_ms)||e.signed_at_ms<1||e.signed_at_ms>r.verified_at_ms)deny('event_signature_unverified');
 if(e.signer_authority!==undefined&&(e.signer_authority!=='verified_request_owner'||e.signer_subject!==binding.customer_gid))deny('event_signature_unverified');
 if(e.payment_method_reference!==undefined&&e.payment_method_reference!==null&&(typeof e.payment_method_reference!=='string'||e.payment_method_reference.length<3||e.payment_method_reference.length>256))deny('event_consent_unverified');
 if(kind==='event_autopay_consent'&&(e.amount_cents!==binding.amount_cents||e.currency!==binding.currency||e.charge_at_ms!==binding.charge_at_ms||e.one_time!==true||!['not_attempted','pending','succeeded','failed'].includes(e.charge_state)))deny('event_consent_unverified');
 const proof=Object.freeze({state:'verified',kind,binding:Object.freeze(structuredClone(binding)),evidence:Object.freeze(e),verified_at_ms:r.verified_at_ms,valid_until_ms:r.verified_at_ms+60000});eventEvidence.add(proof);return proof;
}
export function isVerifiedWorkEventAgreementEvidence(proof){return eventEvidence.has(proof);}

async function currentEventDocument({tx,submissionId,source,now}){
 const plan=await tx.readPlan(submissionId);if(!plan)deny('resource_plan_required');
 const b=plan.binding,accepted=await readAcceptedWorkQuoteForDraft({db:tx.db,submissionId,revision:b.agreement_revision,operationId:b.acceptance_operation_id,readAuthorizedSource:async()=>source,nowMs:now()});
 const snapshot=await tx.readSnapshot(b),review=await tx.readResourcePlan(b,snapshot);if(review.state!=='verified')deny('resource_plan_changed');
 const {prepareWorkEventPaymentTerms}=await import('./work-event-payment.mjs');
 return {accepted,payment:prepareWorkEventPaymentTerms({accepted,command:b})};
}
const evidenceBindingOf=p=>({shop:p.terms.shop,request_id:p.terms.request_id,customer_gid:p.terms.customer_gid,agreement_revision:p.terms.agreement_revision,agreement_hash:p.terms.agreement_hash,document_sha256:p.document_sha256,payment_terms_sha256:p.hash});
const actionReceipt=(r,duplicate)=>({state:'recorded',operation_id:r.operation_id,receipt_id:r.evidence?.receipt_id??r.target_operation_id,kind:r.kind,action:r.action,duplicate,can_charge_customer:false,can_confirm_booking:false});
// Private authority command. Identity/readOwnedSource/now come ONLY from the
// existing verified Customer Account boundary, never browser identity claims.
export async function recordWorkEventAgreementAction({storage,submissionId,identity,readOwnedSource,action,operationId,documentHash,consent=false,amountCents,currency,chargeAtMs,paymentMethodReference=null,verifyPaymentMethod,targetOperationId=null,validUntilMs,now=Date.now}={}){
 key(submissionId,operationId);
 if(identity?.shop!==SHOP||!GID.test(identity.customerGid)||!['sign','autopay_opt_in','autopay_revoke'].includes(action))deny('unauthorized');
 const kind=action==='sign'?'event_signature':'event_autopay_consent';
 const inputHash=agreementHash({submissionId,customer_gid:identity.customerGid,action,documentHash:documentHash??null,consent,amountCents:amountCents??null,currency:currency??null,chargeAtMs:chargeAtMs??null,paymentMethodReference,targetOperationId});
 return storage.transaction(async tx=>{
  const source=await readOwnedSource({submissionId,customerGid:identity.customerGid});if(source?.customer_gid!==identity.customerGid)deny('owner_unverified');
  const existing=await tx.readAgreementOperation(operationId);
  if(existing){if(existing.input_sha256!==inputHash||existing.customer_gid!==identity.customerGid||existing.request_id!==submissionId||existing.kind!==kind)deny('operation_conflict');return actionReceipt(existing,true);}
  for(const table of ['jill_work_quote_decisions','jill_work_quote_publications','jill_work_booking_fact_reviews'])if(await tx.db.prepare('SELECT operation_id FROM '+table+' WHERE shop=? AND operation_id=?').bind(SHOP,operationId).first())deny('operation_conflict');
  const latest=await tx.readAgreementEvidence(submissionId,kind);let evidence=null;
  if(action==='autopay_revoke'){
   if(latest?.action!=='autopay_opt_in'||latest.operation_id!==targetOperationId||latest.customer_gid!==identity.customerGid)deny('consent_changed');
  }else{
   const {payment:p}=await currentEventDocument({tx,submissionId,source,now});if(p.terms.customer_gid!==identity.customerGid||documentHash!==p.document_sha256)deny('document_changed');
   const binding=evidenceBindingOf(p);
   evidence={receipt_id:'jill:agreement-evidence:'+operationId,signer_subject:identity.customerGid,signer_authority:'verified_request_owner',authorized_customer_gid:identity.customerGid,agreement_revision:binding.agreement_revision,agreement_hash:binding.agreement_hash,document_sha256:binding.document_sha256,payment_terms_sha256:binding.payment_terms_sha256,signed_at_ms:now()};
   if(action==='autopay_opt_in'){
    const signature=await tx.readAgreementEvidence(submissionId,'event_signature');if(!signature?.evidence||signature.evidence.document_sha256!==documentHash)deny('signature_required');
    if(consent!==true||amountCents!==p.terms.balance_cents||currency!==p.terms.currency||chargeAtMs!==p.terms.balance_due_at_ms||amountCents<=0)deny('consent_terms_changed');
    if(paymentMethodReference!==null){if(typeof paymentMethodReference!=='string'||paymentMethodReference.length<3||paymentMethodReference.length>256||/[\x00-\x1f]/.test(paymentMethodReference)||typeof verifyPaymentMethod!=='function')deny('payment_method_unverified');const method=await verifyPaymentMethod({shop:SHOP,customerGid:identity.customerGid,reference:paymentMethodReference});if(method?.state!=='verified'||method.shop!==SHOP||method.customer_gid!==identity.customerGid||method.reference!==paymentMethodReference||!Number.isSafeInteger(method.verified_at_ms)||method.verified_at_ms>now()||now()-method.verified_at_ms>60000)deny('payment_method_unverified');}
    evidence={...evidence,amount_cents:amountCents,currency,charge_at_ms:chargeAtMs,one_time:true,charge_state:'not_attempted',payment_method_reference:paymentMethodReference};
   }
  }
  // Reverify ownership/session after all async dependencies. D1 final epoch
  // also guards changes to agreement, plan, receipts and resource reviews.
  const current=await readOwnedSource({submissionId,customerGid:identity.customerGid});if(current.customer_gid!==source.customer_gid||current.sha256!==source.sha256||current.revision!==source.revision)deny('owner_unverified');
  const receipt={kind,action,operation_id:operationId,input_sha256:inputHash,request_id:submissionId,customer_gid:identity.customerGid,sequence:(latest?.sequence??0)+1,evidence,target_operation_id:targetOperationId,recorded_at_ms:now()};
  await tx.stageAgreementEvidence(receipt);return actionReceipt(receipt,false);
 },{validUntilMs});
}
// Source producer for the existing readers. Requests are signed server reads;
// a requested fingerprint is compared to stored/current authority, never echoed
// into a newly issued signature or consent receipt.
export function createWorkEventAgreementEvidenceTransport({enabled=false,storage,secret,readAuthorizedSource,now=Date.now}={}){
 return async request=>{
  if(enabled!==true)deny('evidence_not_enabled');
  const {verifyWorkQuoteAuthorityEvidenceRequest,signWorkQuoteAuthorityEvidenceResponse}=await import('./work-quote-decision-history.mjs');
  const r=verifyWorkQuoteAuthorityEvidenceRequest({request,secret,now});
  const result=await storage.transaction(async tx=>{
   const source=await readAuthorizedSource({submissionId:r.binding.request_id});if(source?.customer_gid!==r.binding.customer_gid)deny('owner_unverified');
   const saved=await tx.readAgreementEvidence(r.binding.request_id,r.kind);if(!saved)return {state:'missing'};
   if(saved.customer_gid!==source.customer_gid)deny('owner_unverified');if(saved.action==='autopay_revoke')return {state:'revoked'};
   let p;try{p=(await currentEventDocument({tx,submissionId:r.binding.request_id,source,now})).payment;}catch{return {state:'superseded'};}
   const expected={...evidenceBindingOf(p),...(r.kind==='event_autopay_consent'?{amount_cents:p.terms.balance_cents,currency:p.terms.currency,charge_at_ms:p.terms.balance_due_at_ms}:{})};
   if(agreementHash(expected)!==agreementHash(r.binding)||saved.evidence.document_sha256!==expected.document_sha256||saved.evidence.agreement_revision!==expected.agreement_revision||saved.evidence.payment_terms_sha256!==expected.payment_terms_sha256)return {state:'superseded'};
   return {state:'present',evidence:saved.evidence};
  },{validUntilMs:r.timestamp+60000});
  return signWorkQuoteAuthorityEvidenceResponse({request:r,state:result.state,evidence:result.evidence??null,secret,now});
 };
}

// Customer-facing signing document projection within the same agreement flow.
// Omit source/actor/resource assignments and provider method references.
export async function readWorkEventAgreementDocument({storage,submissionId,identity,readOwnedSource,validUntilMs,now=Date.now}={}){
 if(identity?.shop!==SHOP||!GID.test(identity.customerGid))deny('unauthorized');
 return storage.transaction(async tx=>{
  const source=await readOwnedSource({submissionId,customerGid:identity.customerGid});if(source?.customer_gid!==identity.customerGid)deny('owner_unverified');
  const {payment:p}=await currentEventDocument({tx,submissionId,source,now});
  const quote=await readOwnedWorkQuote({db:tx.db,submissionId,identity,readOwnedSource:async()=>source,nowMs:now()});
  const fields=['version','currency','total_cents','deposit_cents','balance_cents','first_setup_ms','time_zone','balance_due_at_ms','reminder_at_ms'];
  return {state:'available',quote:projectOwnedWorkQuotePreview(quote).quote,document_sha256:p.document_sha256,payment_terms:Object.fromEntries(fields.map(k=>[k,p.terms[k]])),signature_optional:false,autopay_optional:true,can_charge_customer:false,can_confirm_booking:false};
 },{validUntilMs});
}
