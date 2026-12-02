const JILL = {
  SOURCE: 'JILL custom order',
  STORE_URL: 'https://jillonlinestore.com',
  STORE_EMAIL: 'info@jillonlinestore.com',
  SHEET_NAME: 'Submissions',
  SHEET_ID: '1xVG4Jvh-vLB6BH5QitNcLQuaLj6DkXeSlFHg_LkECT8',
  SHOPIFY_API_VERSION: '2026-07'
};

// False in canonical production and WORK Rewards builds. Only the dedicated
// isolated Custom Orders QA bundle may change this to true.
const JILL_CUSTOM_ORDER_SANDBOX = false;

const HEADERS = [
  'submission_id',
  'status',
  'submitted_at',
  'name',
  'email',
  'phone',
  'preferred_contact',
  'event_date',
  'date_needed',
  'fulfillment',
  'city',
  'state',
  'zip',
  'theme',
  'colors',
  'collections',
  'products',
  'reference_images',
  'marketing_consent',
  'marketing_consent_at',
  'marketing_consent_source',
  'raw_payload'
];


/* ---------------------------
   RUN THIS ONCE MANUALLY
---------------------------- */

function setupJill() {
  if (JILL_REWARDS_RUNTIME === 'WORK' && !JILL_CUSTOM_ORDER_SANDBOX) {
    throw new Error('WORK Rewards worker cannot access the Custom Order sheet.');
  }
  const ss = SpreadsheetApp.openById(JILL.SHEET_ID);
  let sheet = ss.getSheetByName(JILL.SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(JILL.SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }

  ensureHeaders_(sheet);

  const url = 'https://docs.google.com/spreadsheets/d/' + JILL.SHEET_ID;
  Logger.log('JILL lead sheet: ' + url);
  return url;
}


/* ---------------------------
   WEB APP
---------------------------- */

function doGet(e) {
  if (JILL_CUSTOM_ORDER_SANDBOX) {
    return ContentService.createTextOutput('JILL WORK Custom Orders QA online.')
      .setMimeType(ContentService.MimeType.TEXT);
  }
  if (e && e.parameter && e.parameter.code) {
    return handleShopifyOAuthCallback_(e);
  }

  // Permanent read-only rewards watchdog. This endpoint is intentionally safe
  // to call without a shared secret: it reports operational health only.
  // All repair, synchronization and reconciliation are owned by internal
  // scheduled maintenance, never by an external health request.
  if (
    e &&
    e.parameter &&
    clean_(e.parameter.jill_rewards_watchdog) === '1'
  ) {
    try {
      return json_(runJillRewardsWatchdog_());
    } catch (err) {
      console.error(
        'JILL Rewards watchdog failed: ' +
        (err && err.stack ? err.stack : err)
      );
      return json_({
        ok: false,
        watchdog: true,
        engine_version: JILL_REWARDS_ENGINE_VERSION,
        build_sha: JILL_REWARDS_BUILD_SHA,
        error: String(err)
      });
    }
  }

  return ContentService
    .createTextOutput('JILL Custom Order Automation is online.')
    .setMimeType(ContentService.MimeType.TEXT);
}

function doPost(e) {
  if (clean_(e && e.parameter && e.parameter.jill_rewards_adjustment_apply) === '1') {
    return jillWorkRewardAdjustmentRequest_(e);
  }
  if (clean_(e && e.parameter && e.parameter.jill_order_customer_reply) === '1') {
    return jillWorkCustomerReply_(e);
  }
  if (clean_(e && e.parameter && e.parameter.jill_order_merchant_thread) === '1') {
    return jillWorkMerchantThread_(e);
  }
  // Distinct WORK HQ merchant-wide read. Rejected in LIVE and in WORK Rewards;
  // HMAC uses a separate dedicated read-only secret, not the guest gateway key.
  if (clean_(e && e.parameter && e.parameter.jill_order_merchant_list) === '1') {
    return jillWorkHqMerchantList_(e);
  }
  // Exact-ID merchant full detail — read-only WORK QA source, signed HMAC.
  // This never accepts a customer JWT, public URL, email or browser token.
  if (clean_(e && e.parameter && e.parameter.jill_order_merchant_detail) === '1') {
    return jillWorkHqMerchantDetail_(e);
  }
  // Dedicated merchant command gate. QA only; NEVER an anonymous customer API.
  if (clean_(e && e.parameter && e.parameter.jill_order_merchant_command) === '1') {
    return jillWorkHqMerchantCommand_(e);
  }
  // Private WORK QA account-list operation. Never a public guest lookup.
  if (clean_(e && e.parameter && e.parameter.jill_order_customer_list) === '1') {
    return jillCustomOrderGatewayCustomerList_(e);
  }
  // Restricted server-to-server proof of an already-persisted request.
  // NOT a public customer lookup and NOT a status mutation.
  if (clean_(e && e.parameter && e.parameter.jill_order_receipt) === '1') {
    return jillCustomOrderGatewayReceipt_(e);
  }
  const lock = LockService.getScriptLock();
  const suppliedRewardSecret = clean_(
    e && e.parameter ? e.parameter.jill_rewards_hook : ''
  );
  const suppliedRewardTopic = clean_(
    e && e.parameter ? e.parameter.jill_rewards_topic : ''
  );
  // Mark only successfully authenticated Rewards deliveries for retryable
  // failure handling. An unauthenticated POST must not enter that path.
  let verifiedRewardHook = false;

  // An isolated WORK Rewards deployment does not accept Custom Order writes.
  if (JILL_REWARDS_RUNTIME === 'WORK') {
    if (JILL_CUSTOM_ORDER_SANDBOX && (suppliedRewardSecret || suppliedRewardTopic)) {
      return json_({ok:false,error:'Custom Order QA project does not accept Rewards webhooks.'});
    }
    if (!JILL_CUSTOM_ORDER_SANDBOX && !(suppliedRewardSecret && suppliedRewardTopic)) {
      return json_({ok:false,error:'WORK Rewards backend accepts Rewards webhooks only.'});
    }
  }

  try {
    lock.waitLock(10000);

    if (suppliedRewardSecret || suppliedRewardTopic) {
      const subscription = rewardWebhookSubscriptionForKey_(
        suppliedRewardTopic
      );

      if (
        !subscription ||
        !constantTimeEqual_(
          suppliedRewardSecret,
          rewardWebhookSecret_(subscription.key)
        )
      ) {
        return json_({ ok: false, error: 'Invalid rewards webhook' });
      }

      verifiedRewardHook = true;
      return handleJillRewardsWebhook_(e);
    }

    // During migration, legacy direct submissions continue to work only
    // until JILL_CUSTOM_ORDER_REQUIRE_GATEWAY is explicitly enabled.
    // Once enabled, any direct browser POST without a valid gateway HMAC
    // is refused. This toggle must be set only after gateway E2E QA.
    if (!jillCustomOrderGatewaySubmissionAllowed_(e)) {
      return customOrderFailure_(
        'gateway_required',
        'The Custom Order submission could not be authenticated.', false
      );
    }
    const data = parsePayload_(e);

    if (clean_(data.source) !== JILL.SOURCE) {
      return customOrderFailure_(
        'invalid_source',
        'Invalid Custom Order source.',
        false
      );
    }

    const email = clean_(data.email).toLowerCase();

    if (!isValidEmail_(email)) {
      return customOrderFailure_(
        'invalid_email',
        'A valid email address is required.',
        false
      );
    }

    data.email = email;

    const submissionId =
      clean_(data.submission_id) ||
      fingerprint_([
        email,
        data.name,
        data.date_needed,
        data.submitted_at
      ].join('|'));

    data.submission_id = submissionId;

    const sheet = getSheet_();
    const existingRow = findSubmissionRow_(sheet, submissionId);
    const statusColumn = HEADERS.indexOf('status') + 1;
    const duplicate = Boolean(existingRow);
    let currentStatus = '';

    if (existingRow) {
      currentStatus = clean_(
        sheet.getRange(existingRow, statusColumn).getValue()
      );
      // Once a submission ID is accepted, its persisted request payload is
      // immutable. Retrying with different content must never masquerade as
      // a previously received order. Compare the canonical transported
      // payload, not mutable Shopify/email integration status fields.
      const payloadColumn=HEADERS.indexOf('raw_payload')+1;
      const storedRaw=String(sheet.getRange(existingRow,payloadColumn).getValue()||'');
      const suppliedRaw=String(data.raw_payload||'');
      if (!storedRaw || !suppliedRaw || storedRaw!==suppliedRaw) {
        return customOrderFailure_(
          'submission_conflict',
          'This request ID already belongs to a different submitted request.',
          false
        );
      }
    }

    // Verified signed Shopify identity is bound before inserting the source
    // row; an interrupted write leaves only an unusable orphan owner record
    // which the EXACT same owner/payload may reconcile on retry. Replaying
    // a previously guest-owned submission while signed-in cannot claim it.
    if(JILL_CUSTOM_ORDER_SANDBOX) {
      try {
        jillCustomOrderOwnerBind_(submissionId,
          String(e.parameter.jill_order_owner_gid||''),
          String(data.raw_payload||''),duplicate);
      } catch(ownerErr) {
        return customOrderFailure_('owner_conflict',
          'This Custom Order cannot be assigned to that account.',false);
      }
    } else if(e.parameter.jill_order_owner_gid) {
      return customOrderFailure_('owner_not_enabled',
        'Authenticated Custom Order ownership is not enabled.',false);
    }
    const row = existingRow || saveSubmission_(sheet, data);
    // A receipt event is written while the existing POST lock is held.
    // If it fails, retries reconcile by submission_id rather than inventing
    // a successful delivery or duplicating an event.
    jillCustomOrderEnsureReceived_(submissionId, data.submitted_at);
    const state = submissionState_(currentStatus);

    // The dedicated QA project proves receipt, deduplication and workflow
    // history only. It NEVER syncs Shopify customers or sends merchant/
    // customer emails. The Rewards WORK project keeps this flag false.
    if (JILL_CUSTOM_ORDER_SANDBOX) {
      return customOrderSuccess_(submissionId, duplicate);
    }

    if (!existingRow) {
      writeSubmissionStatus_(sheet, row, statusColumn, state);
    }

    if (submissionComplete_(state)) {
      return customOrderSuccess_(submissionId, true);
    }

    // Shopify synchronization is designed to be safely repeatable. If an
    // execution ended while this stage was ATTEMPTING, a retry may run it
    // again because customerSet, metafieldsSet, and the consent mutation all
    // converge on the same submitted state/timestamp.
    if (state.shopify !== 'SYNCED') {
      state.shopify = 'ATTEMPTING';
      writeSubmissionStatus_(sheet, row, statusColumn, state);

      try {
        syncShopifyCustomer_(data);
        state.shopify = 'SYNCED';
      } catch (shopifyErr) {
        state.shopify = 'ERROR';
        logSubmissionStageError_(
          submissionId,
          'Shopify sync',
          shopifyErr
        );
      }

      writeSubmissionStatus_(sheet, row, statusColumn, state);
    }

    // Email is intentionally at-most-once across ambiguous retries. The
    // ATTEMPTING state is persisted before calling MailApp. If the process is
    // interrupted after Google accepted the message but before ACCEPTED can be
    // persisted, a retry will not send a duplicate message automatically.
    if (emailStageShouldAttempt_(state.customerEmail)) {
      state.customerEmail = 'ATTEMPTING';
      writeSubmissionStatus_(sheet, row, statusColumn, state);

      try {
        sendCustomerConfirmation_(data);
        state.customerEmail = 'ACCEPTED';
      } catch (customerEmailErr) {
        state.customerEmail = 'ERROR';
        logSubmissionStageError_(
          submissionId,
          'Customer confirmation email',
          customerEmailErr
        );
      }

      writeSubmissionStatus_(sheet, row, statusColumn, state);
    }

    if (emailStageShouldAttempt_(state.merchantEmail)) {
      state.merchantEmail = 'ATTEMPTING';
      writeSubmissionStatus_(sheet, row, statusColumn, state);

      try {
        sendMerchantNotification_(data);
        state.merchantEmail = 'ACCEPTED';
      } catch (merchantEmailErr) {
        state.merchantEmail = 'ERROR';
        logSubmissionStageError_(
          submissionId,
          'Merchant notification email',
          merchantEmailErr
        );
      }

      writeSubmissionStatus_(sheet, row, statusColumn, state);
    }

    if (!submissionComplete_(state)) {
      console.error(
        'Custom Order downstream incomplete ' + submissionId + ': ' +
        submissionStatusValue_(state)
      );
    }

    // The request itself is accepted once it is persisted. Downstream stage
    // truth is kept in the canonical Sheet status and execution logs rather
    // than falsely claiming inbox delivery in the HTTP response.
    return customOrderSuccess_(submissionId, duplicate);

  } catch (err) {
    console.error(
      'Custom Order backend failure: ' +
      (err && err.stack ? err.stack : err)
    );

    // Let Shopify retry a verified rewards webhook when processing fails.
    if (verifiedRewardHook) {
      throw err;
    }

    return customOrderFailure_(
      'backend_error',
      'The Custom Order request could not be processed.',
      true
    );

  } finally {
    try {
      lock.releaseLock();
    } catch (err) {}
  }
}



/* ---------------------------
   CUSTOM ORDER WORKFLOW V1 — MERCHANT-AUTHORIZED EVENT LOG
   Does not accept commands through public doGet/doPost.
   WORK Rewards deployments reject all workflow writes.
   The existing Submissions sheet remains the intake source.
---------------------------- */

const JILL_CUSTOM_WORKFLOW = Object.freeze({
  EVENTS_SHEET: 'CustomOrderEvents',
  ADMIN_PROPERTY: 'JILL_CUSTOM_ORDER_ADMINS',
  HEADERS: [
    'event_id','submission_id','revision','customer_status','internal_status',
    'public_note','internal_note','evidence_ref','actor','occurred_at','source'
  ],
  STATUSES: [
    'received','reviewing','awaiting_approval','in_production',
    'ready_pickup','on_hold','cancelled','completed'
  ],
  INTERNAL: [
    'new','needs_quote','waiting_customer','materials_ordered',
    'proof_revision','printing','assembly','quality_check','ready','none'
  ],
  TRANSITIONS: {
    received: ['reviewing','on_hold','cancelled'],
    reviewing: ['awaiting_approval','in_production','on_hold','cancelled'],
    awaiting_approval: ['reviewing','on_hold','cancelled'],
    in_production: ['ready_pickup','on_hold','cancelled'],
    ready_pickup: ['completed','on_hold'],
    on_hold: ['reviewing','in_production','cancelled'],
    cancelled: [],
    completed: []
  }
});

function jillCustomOrderAssertLive_() {
  if (JILL_REWARDS_RUNTIME !== 'LIVE' &&
      !(JILL_REWARDS_RUNTIME === 'WORK' && JILL_CUSTOM_ORDER_SANDBOX)) {
    throw new Error('Custom Order workflow is disabled in the isolated WORK Rewards backend.');
  }
  if (!JILL.SHEET_ID || !JILL.SHEET_NAME) {
    throw new Error('Canonical Custom Order spreadsheet is not configured.');
  }
}

function jillCustomOrderActor_() {
  jillCustomOrderAssertLive_();
  // No caller-provided identity, access by email, or web-app query argument.
  // Missing Google identity or allowlist fails closed.
  const props = PropertiesService.getScriptProperties();
  const allowed = String(props.getProperty(JILL_CUSTOM_WORKFLOW.ADMIN_PROPERTY) || '')
    .toLowerCase().split(',').map(function(x) { return x.trim(); }).filter(Boolean);
  const email = String(Session.getActiveUser().getEmail() || '').toLowerCase().trim();
  if (!email || allowed.indexOf(email) === -1) {
    throw new Error('Custom Order operator is not authorized.');
  }
  return email;
}

function jillCustomOrderEventsSheet_() {
  jillCustomOrderAssertLive_();
  const spreadsheet = SpreadsheetApp.openById(JILL.SHEET_ID);
  let sheet = spreadsheet.getSheetByName(JILL_CUSTOM_WORKFLOW.EVENTS_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(JILL_CUSTOM_WORKFLOW.EVENTS_SHEET);
    sheet.getRange(1,1,1,JILL_CUSTOM_WORKFLOW.HEADERS.length)
      .setValues([JILL_CUSTOM_WORKFLOW.HEADERS]);
    sheet.setFrozenRows(1);
  }
  const headers = sheet.getRange(1,1,1,JILL_CUSTOM_WORKFLOW.HEADERS.length)
    .getValues()[0];
  if (JSON.stringify(headers) !== JSON.stringify(JILL_CUSTOM_WORKFLOW.HEADERS)) {
    throw new Error('Custom Order event ledger headers drifted; refusing writes.');
  }
  return sheet;
}

function jillCustomOrderEventsFor_(sheet, submissionId) {
  const count = sheet.getLastRow() - 1;
  if (count <= 0) return [];
  const values = sheet.getRange(2,1,count,JILL_CUSTOM_WORKFLOW.HEADERS.length)
    .getValues();
  const out = [];
  values.forEach(function(row) {
    if (String(row[1]) !== submissionId) return;
    const result = {};
    JILL_CUSTOM_WORKFLOW.HEADERS.forEach(function(key,index) {
      result[key] = String(row[index] == null ? '' : row[index]);
    });
    const revision = Number(result.revision);
    if (!Number.isSafeInteger(revision) || revision !== out.length + 1 ||
        JILL_CUSTOM_WORKFLOW.STATUSES.indexOf(result.customer_status) === -1 ||
        !result.event_id) {
      throw new Error('Custom Order event history is inconsistent; refusing updates.');
    }
    result.revision = revision;
    out.push(result);
  });
  return out;
}

function jillCustomOrderAppendEvent_(sheet, event) {
  const row = JILL_CUSTOM_WORKFLOW.HEADERS.map(function(field) {
    return String(event[field] == null ? '' : event[field]);
  });
  sheet.appendRow(row);
  SpreadsheetApp.flush();
  // Canonical event commits invalidate the ephemeral WORK-only Google cache.
  // This is not a second status authority and is never enabled in LIVE.
  if(JILL_REWARDS_RUNTIME==='WORK' && JILL_CUSTOM_ORDER_SANDBOX===true)
    CacheService.getScriptCache().remove(JILL_WORK_HQ_CACHE_KEY);
}

function jillCustomOrderEnsureReceived_(submissionId, submittedAt) {
  jillCustomOrderAssertLive_();
  if (!/^jill:[A-Za-z0-9._:-]{4,125}$/.test(String(submissionId))) {
    // Historical submissions may use older IDs; still require a strict
    // opaque identifier and do not attempt to derive customer identity.
    if (!/^[A-Za-z0-9._:-]{8,128}$/.test(String(submissionId))) {
      throw new Error('Invalid Custom Order submission identifier.');
    }
  }
  const sheet = jillCustomOrderEventsSheet_();
  const existing = jillCustomOrderEventsFor_(sheet,String(submissionId));
  if (existing.length) return existing[existing.length-1];
  const received = {
    event_id:'received:'+submissionId,
    submission_id:submissionId,revision:1,customer_status:'received',
    internal_status:'new',public_note:'',internal_note:'',evidence_ref:'',
    actor:'system:intake',
    occurred_at:!isNaN(Date.parse(submittedAt)) ?
      new Date(submittedAt).toISOString() : new Date().toISOString(),
    source:'intake'
  };
  jillCustomOrderAppendEvent_(sheet,received);
  return received;
}

// Minimal customer-facing order details. Called ONLY AFTER verifying the
// original payload hash and immutable, Shopify-signed owner ledger.
function jillCustomOrderAccountSummary_(rawPayload) {
  // Historic workflow projections omit the optional summary input.
  // Private account reads NEVER do: they first verify stored payload hash.
  if(rawPayload===undefined)return {items:[],date_needed:'',fulfillment:''};
  const request=JSON.parse(String(rawPayload||''));
  if(!request||typeof request!=='object'||Array.isArray(request))
    throw new Error('Invalid private Custom Order payload.');
  const supplied=Array.isArray(request.items)?request.items:[];
  if(supplied.length>20)throw new Error('Oversized customer order summary.');
  const items=supplied.map(function(item) {
    const title=typeof item.title==='string'?item.title.trim():'';
    const quantity=Number(item.quantity);
    if(!title||title.length>120||!Number.isSafeInteger(quantity)||
       quantity<1||quantity>999)
      throw new Error('Invalid private Custom Order item.');
    return {title:title,quantity:quantity};
  });
  const planning=request.planning||{};
  const date=typeof planning.date_needed==='string'?planning.date_needed:'';
  if(date && !/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error('Invalid private Custom Order date.');
  const raw=typeof planning.fulfillment==='string'?
    planning.fulfillment.toLowerCase():'';
  const fulfillment=raw==='pickup'||raw==='shipping'?raw:'';
  return {items:items,date_needed:date,fulfillment:fulfillment};
}
function jillCustomOrderCustomerProjection_(submissionId,events,rawPayload) {
  // Internal-only projection; NEVER expose through public doGet/doPost.
  // A future authenticated endpoint must first verify the session-token
  // customer ID and explicit request ownership before calling this.
  const history=Array.isArray(events)?events:[];
  if (!history.length)return null;
  const latest=history[history.length-1];
  return {
    submission_id:submissionId,
    summary:jillCustomOrderAccountSummary_(rawPayload),
    revision:Number(latest.revision),
    status:latest.customer_status,
    updated_at:latest.occurred_at,
    timeline:history.map(function(event) {
      return {
        status:event.customer_status,
        note:event.public_note||'',
        occurred_at:event.occurred_at
      };
    })
  };
}

function jillCustomOrderMerchantRead(submissionId) {
  jillCustomOrderActor_();
  const id=String(submissionId || '').trim();
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(id)) throw new Error('Invalid submission ID.');
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const source=getSheet_();
    const row=findSubmissionRow_(source,id);
    if (!row) return null;
    const sheet=jillCustomOrderEventsSheet_();
    const events=jillCustomOrderEventsFor_(sheet,id);
    if (!events.length) return {submission_id:id,needs_backfill:true};
    const current=events[events.length-1];
    return {
      submission_id:id,revision:events.length,
      customer_status:current.customer_status,
      internal_status:current.internal_status,
      public_note:current.public_note,
      last_updated_at:current.occurred_at,
      history:events.map(function(event) {
        return {
          revision:Number(event.revision),customer_status:event.customer_status,
          internal_status:event.internal_status,public_note:event.public_note,
          internal_note:event.internal_note,evidence_ref:event.evidence_ref,
          actor:event.actor,occurred_at:event.occurred_at,source:event.source
        };
      })
    };
  } finally {lock.releaseLock();}
}

function jillCustomOrderMerchantUpdate(command) {
  return jillCustomOrderMerchantUpdateAsActor_(command,jillCustomOrderActor_());
}
// One canonical event writer for editor-authorized desk commands and separately
// HMAC-authorized Shopify WORK Owner requests. Validation, lock, revision CAS,
// transition rules and idempotency are deliberately not duplicated.
function jillCustomOrderMerchantUpdateAsActor_(command,actor,customerOwnerGid,receiptOnly) {
  jillCustomOrderAssertLive_();
  if(typeof actor!=='string'||actor.length<3||actor.length>150)
    throw new Error('Invalid merchant actor.');
  const data=command || {};
  const id=String(data.submission_id || '').trim();
  const op=String(data.operation_id || '').trim();
  let status=String(data.customer_status || '').trim();
  let internal=String(data.internal_status || '').trim();
  const note=String(data.public_note || '').trim();
  const privateNote=String(data.internal_note || '').trim();
  const evidence=String(data.handoff_reference || '').trim();
  const expected=Number(data.expected_revision);
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(id) ||
      !/^[A-Za-z0-9._:-]{8,128}$/.test(op) ||
      !Number.isSafeInteger(expected) || expected < 1 ||
      JILL_CUSTOM_WORKFLOW.STATUSES.indexOf(status) === -1 ||
      (internal && JILL_CUSTOM_WORKFLOW.INTERNAL.indexOf(internal) === -1) ||
      note.length > 500 || privateNote.length > 2000 || evidence.length > 256) {
    throw new Error('Invalid Custom Order update command.');
  }
  if (status==='completed' && !evidence) {
    throw new Error('Completion requires a recorded merchant handoff reference.');
  }
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const source=getSheet_();
    const row=findSubmissionRow_(source,id);
    if (!row) throw new Error('Custom Order request does not exist.');
    if(customerOwnerGid) {
      if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true||
         !/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(customerOwnerGid)||
         actor!=='shopify:WORK:customer:'+customerOwnerGid.split('/').pop()||
         privateNote||evidence||!note||
         !/^jill:customer:reply:[0-9a-f-]{36}$/.test(op))
        throw new Error('Customer reply forbidden.');
      const ownerSheet=jillCustomOrderOwnersSheet_(false);
      if(!ownerSheet||ownerSheet.getLastRow()>5001||source.getLastRow()>5001)
        throw new Error('Customer reply forbidden.');
      const owners=jillCustomOrderOwnerRows_(ownerSheet);
      if(owners.length>5000||new Set(owners.map(function(x){return x.id;})).size!==owners.length)
        throw new Error('Customer reply forbidden.');
      const owner=owners.filter(function(x){return x.id===id;});
      const raw=String(source.getRange(row,HEADERS.indexOf('raw_payload')+1).getValue()||'');
      if(owner.length!==1||owner[0].gid!==customerOwnerGid||
         !raw||jillCustomOrderOwnerHash_(raw)!==owner[0].hash)
        throw new Error('Customer reply forbidden.');
    }
    const sheet=jillCustomOrderEventsSheet_();
    if(customerOwnerGid&&sheet.getLastRow()>501)
      throw new Error('Customer reply history full.');
    let events=jillCustomOrderEventsFor_(sheet,id);
    if (!events.length) {
      if(customerOwnerGid)throw new Error('Customer reply receipt not found.');
      const at=source.getRange(row,HEADERS.indexOf('submitted_at')+1).getValue();
      jillCustomOrderEnsureReceived_(id,String(at||''));
      events=jillCustomOrderEventsFor_(sheet,id);
    }
    const duplicate=events.find(function(item){return item.event_id===op;});
    if (duplicate) {
      if(customerOwnerGid) {
        status=duplicate.customer_status;internal=duplicate.internal_status;
        if(duplicate.actor!==actor||duplicate.source!=='customer_reply_v1'||
           Number(duplicate.revision)!==expected+1)
          throw new Error('Idempotency key was reused for different content.');
      }
      if (duplicate.customer_status!==status ||
          (internal && duplicate.internal_status!==internal) ||
          duplicate.public_note!==note || duplicate.internal_note!==privateNote ||
          duplicate.evidence_ref!==evidence) {
        throw new Error('Idempotency key was reused for different content.');
      }
      return {ok:true,duplicate:true,revision:Number(duplicate.revision),
        customer_status:duplicate.customer_status};
    }
    if(customerOwnerGid&&receiptOnly===true)throw new Error('Customer reply receipt not found.');
    const current=events[events.length-1];
    if(customerOwnerGid) {
      // Customer replies may never advance production, set an internal stage,
      // attach handoff evidence or manufacture an approval/payment event.
      status=current.customer_status;internal=current.internal_status;
      if(['cancelled','completed'].indexOf(status)>=0)
        throw new Error('Customer reply thread closed.');
      if(events.length>=100)throw new Error('Customer reply history full.');
    }
    if (events.length!==expected) {
      throw new Error('Custom Order was updated elsewhere; reload current revision.');
    }
    if (status!==current.customer_status &&
        (JILL_CUSTOM_WORKFLOW.TRANSITIONS[current.customer_status]||[])
          .indexOf(status)===-1) {
      throw new Error('Invalid Custom Order status transition.');
    }
    if (status===current.customer_status && !internal && !note && !privateNote) {
      throw new Error('Empty Custom Order update.');
    }
    const event={
      event_id:op,submission_id:id,revision:expected+1,
      customer_status:status,internal_status:internal||current.internal_status,
      public_note:note,internal_note:privateNote,evidence_ref:evidence,
      actor:actor,occurred_at:new Date().toISOString(),
      source:customerOwnerGid?'customer_reply_v1':'merchant'
    };
    // One canonical append-only event is the commit. No mirrored mutable
    // status cell exists to get out of sync with this revision.
    jillCustomOrderAppendEvent_(sheet,event);
    return {ok:true,duplicate:false,revision:event.revision,
      customer_status:status};
  } finally {lock.releaseLock();}
}

function jillCustomOrderMerchantBackfill(offset,limit) {
  jillCustomOrderActor_();
  const start=Number(offset);
  if (!Number.isSafeInteger(start) || start < 0) {
    throw new Error('Custom Order backfill requires a nonnegative row offset.');
  }
  const maximum=Math.max(1,Math.min(100,Math.floor(Number(limit)||20)));
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet=getSheet_();
    const count=Math.max(0,sheet.getLastRow()-1);
    if (start>=count)return {scanned:0,created:0,next_offset:null};
    const rows=sheet.getRange(start+2,1,Math.min(count-start,maximum),HEADERS.length)
      .getValues();
    let created=0;
    rows.forEach(function(row) {
      const id=String(row[HEADERS.indexOf('submission_id')]||'').trim();
      if (!id)return;
      const eventSheet=jillCustomOrderEventsSheet_();
      const existing=jillCustomOrderEventsFor_(eventSheet,id);
      if (!existing.length) {
        jillCustomOrderEnsureReceived_(
          id,String(row[HEADERS.indexOf('submitted_at')]||'')
        );
        created++;
      }
    });
    return {scanned:rows.length,created:created,
      next_offset:start+rows.length<count ? start+rows.length : null};
  } finally {lock.releaseLock();}
}


// Merchant controls: spreadsheet command desk only. No public HTTP handler,
// account-page mutation, onEdit trigger or polling job processes these rows.
// Authorized operator runs jillCustomOrderMerchantProcessDesk() explicitly.
const JILL_CUSTOM_ORDER_DESK = Object.freeze({
  SHEET: 'CustomOrderDesk',
  HEADERS:[
    'operation_id','submission_id','expected_revision','customer_status',
    'internal_status','public_note','internal_note','handoff_reference',
    'result','processed_at'
  ]
});

function jillCustomOrderMerchantDeskSheet_() {
  jillCustomOrderActor_();
  const spreadsheet=SpreadsheetApp.openById(JILL.SHEET_ID);
  let sheet=spreadsheet.getSheetByName(JILL_CUSTOM_ORDER_DESK.SHEET);
  if (!sheet) {
    sheet=spreadsheet.insertSheet(JILL_CUSTOM_ORDER_DESK.SHEET);
    sheet.getRange(1,1,1,JILL_CUSTOM_ORDER_DESK.HEADERS.length)
      .setValues([JILL_CUSTOM_ORDER_DESK.HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange('D2:D1000').setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(JILL_CUSTOM_WORKFLOW.STATUSES,true)
        .setAllowInvalid(false).build()
    );
    sheet.getRange('E2:E1000').setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(JILL_CUSTOM_WORKFLOW.INTERNAL,true)
        .setAllowInvalid(false).build()
    );
  }
  const headers=sheet.getRange(1,1,1,JILL_CUSTOM_ORDER_DESK.HEADERS.length)
    .getValues()[0];
  if (JSON.stringify(headers)!==JSON.stringify(JILL_CUSTOM_ORDER_DESK.HEADERS)) {
    throw new Error('Merchant command desk headers drifted; refusing edits.');
  }
  return sheet;
}

function jillCustomOrderMerchantSetupDesk() {
  const actor=jillCustomOrderActor_();
  const sheet=jillCustomOrderMerchantDeskSheet_();
  return {ok:true,operator:actor,sheet:sheet.getName(),
    command_columns:JILL_CUSTOM_ORDER_DESK.HEADERS.slice(0,8)};
}

function jillCustomOrderMerchantProcessDesk(limit) {
  jillCustomOrderActor_();
  const max=Math.max(1,Math.min(25,Math.floor(Number(limit)||10)));
  const sheet=jillCustomOrderMerchantDeskSheet_();
  const count=Math.max(0,sheet.getLastRow()-1);
  if (!count)return {processed:0,succeeded:0,rejected:0};
  const rows=sheet.getRange(2,1,count,JILL_CUSTOM_ORDER_DESK.HEADERS.length)
    .getValues();
  let processed=0,succeeded=0,rejected=0;
  rows.forEach(function(values,index) {
    if (processed>=max || !String(values[0]||'').trim() ||
        String(values[8]||'').trim())return;
    processed++;
    try {
      const result=jillCustomOrderMerchantUpdate({
        operation_id:String(values[0]||''),
        submission_id:String(values[1]||''),
        expected_revision:values[2],
        customer_status:String(values[3]||''),
        internal_status:String(values[4]||''),
        public_note:String(values[5]||''),
        internal_note:String(values[6]||''),
        handoff_reference:String(values[7]||'')
      });
      // Event append is authoritative. If writing this acknowledgement fails,
      // a retry with the same operation_id is handled as a duplicate.
      sheet.getRange(index+2,9,1,2)
        .setValues([['APPLIED revision '+result.revision,new Date().toISOString()]]);
      succeeded++;
    } catch(err) {
      // Keep the command as the operator entered it. The operator can
      // correct or retry a rejected row; no status is silently forced.
      const reason=String(err&&err.message||err).slice(0,240);
      sheet.getRange(index+2,9,1,2)
        .setValues([['REJECTED: '+reason,new Date().toISOString()]]);
      rejected++;
    }
  });
  return {processed:processed,succeeded:succeeded,rejected:rejected};
}


// Gateway authentication is deliberately separate from Rewards webhook
// authentication. The secret lives ONLY in Script Properties and the
// server-side Shopify app proxy; never expose it to Liquid or JS.
function jillCustomOrderGatewaySignature_(action,id,timestamp,rawPayload,secret,ownerGid) {
  // Backward-compatible guest envelope: four segments. Signed-in identity
  // uses a fifth mandatory HMAC segment; client-supplied fields cannot
  // rewrite the owner without the gateway's private signing secret.
  const parts=[action,id,timestamp,rawPayload||''];
  if(ownerGid)parts.push(ownerGid);
  const message=parts.join('\n');
  const bytes=Utilities.computeHmacSha256Signature(message,secret);
  return bytes.map(function(value) {
    return ('0'+((value+256)%256).toString(16)).slice(-2);
  }).join('');
}

function jillCustomOrderGatewayVerified_(e,action) {
  if (JILL_REWARDS_RUNTIME==='WORK' && !JILL_CUSTOM_ORDER_SANDBOX) return false;
  const values=e&&e.parameter||{};
  const id=clean_(values.submission_id);
  const timestamp=clean_(values.jill_order_gateway_ts);
  const signature=clean_(values.jill_order_gateway_sig).toLowerCase();
  const secret=PropertiesService.getScriptProperties()
    .getProperty('JILL_CUSTOM_ORDER_GATEWAY_SECRET')||'';
  if (String(secret).length<32 || !/^[A-Za-z0-9._:-]{8,128}$/.test(id) ||
      !/^[0-9]{13}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature) ||
      Math.abs(Date.now()-Number(timestamp))>120000) return false;
  const owner=String(values.jill_order_owner_gid||'');
  if(owner && !/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(owner))
    return false;
  if(action==='customer_list' && (id!=='jill:account-orders' || !owner))
    return false;
  const payload=action==='submit' ? String(values.raw_payload||'') :
    action==='customer_list' ? owner : '';
  if (action==='submit' && !payload) return false;
  // Signed submit owner is the additional HMAC segment, not a mutable
  // customer field in the browser's raw Custom Order JSON.
  const expected=jillCustomOrderGatewaySignature_(
    action,id,timestamp,payload,secret,action==='submit'?owner:''
  );
  return constantTimeEqual_(signature,expected);
}

function jillCustomOrderGatewaySubmissionAllowed_(e) {
  const props=PropertiesService.getScriptProperties();
  const required=JILL_CUSTOM_ORDER_SANDBOX ||
    props.getProperty('JILL_CUSTOM_ORDER_REQUIRE_GATEWAY')==='1';
  const values=e&&e.parameter||{};
  const signed=Boolean(values.jill_order_gateway_sig ||
    values.jill_order_gateway_ts);
  if (signed || required) return jillCustomOrderGatewayVerified_(e,'submit');
  // Transition period only: retiring the unauthenticated ingress must be
  // a separate, verified rollout (never an accidental Git deployment).
  return true;
}

function jillCustomOrderGatewayReceipt_(e) {
  if (!jillCustomOrderGatewayVerified_(e,'receipt')) {
    return json_({version:1,operation:'custom_order.receipt.result',
      ok:false,error:{code:'unauthorized_receipt',retryable:false}});
  }
  const id=String(e.parameter.submission_id);
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    // A verified receipt requires BOTH durable intake row and append-only
    // workflow receipt event, not an email or a "maybe" HTTP response.
    const spreadsheet=SpreadsheetApp.openById(JILL.SHEET_ID);
    const sheet=spreadsheet.getSheetByName(JILL.SHEET_NAME);
    const events=spreadsheet.getSheetByName(JILL_CUSTOM_WORKFLOW.EVENTS_SHEET);
    if (!sheet || !events || !findSubmissionRow_(sheet,id)) {
      return json_({version:1,operation:'custom_order.receipt.result',
        ok:false,error:{code:'receipt_not_found',retryable:true}});
    }
    const matches=jillCustomOrderEventsFor_(events,id);
    if (!matches.length || matches[0].customer_status!=='received') {
      return json_({version:1,operation:'custom_order.receipt.result',
        ok:false,error:{code:'receipt_not_ready',retryable:true}});
    }
    return json_({version:1,operation:'custom_order.receipt.result',
      ok:true,submission_id:id,status:'received',revision:1});
  } finally {lock.releaseLock();}
}



/* WORK CUSTOM ORDER OWNERSHIP V1 — QA ONLY, NO LIVE RETROCLAIM */
const JILL_CUSTOM_OWNER_SHEET='CustomOrderOwners';
const JILL_CUSTOM_OWNER_HEADERS=[
  'submission_id','owner_gid','payload_sha256','bound_at'
];
function jillCustomOrderOwnerHash_(payload) {
  const values=Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,String(payload));
  return values.map(function(v){
    return ('0'+((v+256)%256).toString(16)).slice(-2);
  }).join('');
}
function jillCustomOrderOwnersSheet_(create) {
  const ss=SpreadsheetApp.openById(JILL.SHEET_ID);
  let sheet=ss.getSheetByName(JILL_CUSTOM_OWNER_SHEET);
  if(!sheet && !create)return null;
  if(!sheet) {
    sheet=ss.insertSheet(JILL_CUSTOM_OWNER_SHEET);
    sheet.getRange(1,1,1,4).setValues([JILL_CUSTOM_OWNER_HEADERS]);
    sheet.setFrozenRows(1);
  }
  const headers=sheet.getRange(1,1,1,4).getValues()[0];
  if(JSON.stringify(headers)!==JSON.stringify(JILL_CUSTOM_OWNER_HEADERS))
    throw new Error('Custom Order owner ledger headers drifted.');
  return sheet;
}
function jillCustomOrderOwnerRows_(sheet) {
  if(!sheet || sheet.getLastRow()<2)return [];
  const values=sheet.getRange(2,1,sheet.getLastRow()-1,4).getValues();
  return values.map(function(row){
    return {id:String(row[0]),gid:String(row[1]),hash:String(row[2])};
  });
}
function jillCustomOrderOwnerBind_(submissionId,ownerGid,rawPayload,duplicate) {
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true)
    throw new Error('Owner binding is isolated WORK QA only.');
  if(!/^[A-Za-z0-9._:-]{8,128}$/.test(submissionId)||!rawPayload)
    throw new Error('Invalid owner binding payload.');
  if(ownerGid && !/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(ownerGid))
    throw new Error('Invalid owner identity.');
  const sheet=jillCustomOrderOwnersSheet_(Boolean(ownerGid));
  const rows=jillCustomOrderOwnerRows_(sheet)
    .filter(function(row){return row.id===submissionId;});
  if(rows.length>1)throw new Error('Duplicate owner records.');
  const previous=rows[0]||null;
  const hash=jillCustomOrderOwnerHash_(rawPayload);
  if(duplicate) {
    // Immutable previous GUEST intake must never be claimed by a new login.
    if((previous?.gid||'')!==ownerGid ||
       (previous && previous.hash!==hash))
      throw new Error('Existing intake ownership cannot change.');
    return Boolean(previous);
  }
  if(!ownerGid) {
    if(previous)throw new Error('Orphaned owner collision.');
    return false;
  }
  if(previous) {
    if(previous.gid!==ownerGid||previous.hash!==hash)
      throw new Error('Conflicting owner or original payload.');
    return true;
  }
  // Caller holds the same script lock as canonical Submissions intake.
  sheet.appendRow([submissionId,ownerGid,hash,new Date().toISOString()]);
  SpreadsheetApp.flush();
  return true;
}
function jillCustomOrderGatewayCustomerList_(e) {
  // Access requires internal HMAC; the signing gateway MUST first verify
  // Shopify's account-session JWT (aud,dest,sub,exp,signature).
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true ||
     !jillCustomOrderGatewayVerified_(e,'customer_list')) {
    return json_({version:1,operation:'custom_order.account.list.result',
      ok:false,error:{code:'unauthorized',retryable:false}});
  }
  const gid=String(e.parameter.jill_order_owner_gid);
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const owners=jillCustomOrderOwnersSheet_(false);
    if(!owners)throw new Error('Missing canonical ownership ledger.');
    const allOwners=jillCustomOrderOwnerRows_(owners);
    // A manually corrupted index must never allow two different customers
    // to see a single submission. Reject duplicate IDs GLOBALLY.
    if(allOwners.length>5000 ||
       new Set(allOwners.map(function(row){return row.id;})).size!==allOwners.length)
      throw new Error('Conflicting owner index.');
    const matches=allOwners.filter(function(row){return row.gid===gid;});
    // Fail closed on owner-ledger corruption or unbounded scan.
    if(matches.length>20 ||
       new Set(matches.map(function(row){return row.id;})).size!==matches.length)
      throw new Error('Invalid customer ownership index.');
    // A signed read cannot provision or repair missing evidence.
    const ss=SpreadsheetApp.openById(JILL.SHEET_ID);
    const source=jillWorkHqReadOnlySheet_(ss,JILL.SHEET_NAME,HEADERS);
    const events=jillWorkHqReadOnlySheet_(ss,JILL_CUSTOM_WORKFLOW.EVENTS_SHEET,JILL_CUSTOM_WORKFLOW.HEADERS);
    const result=matches.map(function(row){
      const index=findSubmissionRow_(source,row.id);
      if(!index)throw new Error('Owner refers to missing intake.');
      const stored=String(source.getRange(index,HEADERS.indexOf('raw_payload')+1)
        .getValue()||'');
      if(!stored||jillCustomOrderOwnerHash_(stored)!==row.hash)
        throw new Error('Owner refers to conflicting payload.');
      const history=jillCustomOrderEventsFor_(events,row.id);
      if(!history.length)throw new Error('Missing Custom Order status history.');
      return PropertiesService.getScriptProperties()
        .getProperty('JILL_WORK_CONVERSATION_ENABLED')==='true'?
        jillCustomOrderPublicThread_(row.id,history,stored):
        jillCustomOrderCustomerProjection_(row.id,history,stored);
    });
    return json_({version:1,operation:'custom_order.account.list.result',
      ok:true,orders:result});
  } catch(err) {
    return json_({version:1,operation:'custom_order.account.list.result',
      ok:false,error:{code:'private_read_unavailable',retryable:true}});
  } finally {lock.releaseLock();}
}
/* END WORK CUSTOM ORDER OWNERSHIP V1 */

/* WORK CUSTOM ORDER CONVERSATION — same event writer, additive gated ingress */
function jillCustomOrderPublicThread_(id,history,rawPayload) {
  if(!history.length||history.length>100)throw new Error('Invalid bounded history.');
  let previous='';
  const timeline=[];
  history.forEach(function(event){
    const changed=event.customer_status!==previous;
    previous=event.customer_status;
    if(!changed&&!event.public_note)return;
    const customer=event.source==='customer_reply_v1';
    // Committed reply origin only. The ledger has no current alert policy
    // or customer-visible withdrawal state. A status note may also be public.
    const publicReply=!changed && event.submission_id===id && event.source==='merchant' &&
      event.internal_note==='' && event.evidence_ref==='' &&
      /^shopify:WORK:staff:[1-9][0-9]*$/.test(event.actor) &&
      /^jill:hq:message:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(event.event_id) &&
      typeof event.public_note==='string' && Boolean(event.public_note.trim());
    timeline.push({revision:Number(event.revision),
      ...(publicReply?{public_reply:true}:{}),
      kind:customer?'customer_reply':event.public_note?'merchant_message':'status',
      author:customer?'customer':event.source==='intake'?'system':'jill',
      status:event.customer_status,note:event.public_note||'',occurred_at:event.occurred_at});
  });
  if(!timeline.length)throw new Error('Missing public history.');
  return {submission_id:id,summary:jillCustomOrderAccountSummary_(rawPayload),
    timeline_version:2,revision:history.length,status:previous,
    updated_at:timeline[timeline.length-1].occurred_at,timeline:timeline};
}
function jillWorkCustomerReply_(e) {
  const failed=function(code){return json_({version:1,
    operation:'custom_order.account.reply.result',ok:false,error:{code:code}});};
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true||
     PropertiesService.getScriptProperties().getProperty('JILL_WORK_CONVERSATION_ENABLED')!=='true')
    return failed('forbidden');
  const p=e&&e.parameter||{};
  const fields=['jill_order_customer_reply','shop','jill_order_owner_gid',
    'submission_id','operation_id','expected_revision','text','mode',
    'jill_order_gateway_ts','jill_order_reply_nonce','jill_order_gateway_sig'];
  if(Object.keys(p).length!==fields.length||fields.some(function(k){
    return !e.parameters||!Array.isArray(e.parameters[k])||e.parameters[k].length!==1;
  }))return failed('forbidden');
  const gid=String(p.jill_order_owner_gid||''),ts=String(p.jill_order_gateway_ts||'');
  const nonce=String(p.jill_order_reply_nonce||''),text=String(p.text||'');
  const sig=String(p.jill_order_gateway_sig||'');
  if(p.shop!=='jill-work.myshopify.com'||
     !/^gid:\/\/shopify\/Customer\/[1-9][0-9]*$/.test(gid)||
     !/^[0-9]{13}$/.test(ts)||Math.abs(Date.now()-Number(ts))>60000||
     !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(nonce)||
     !/^[A-Za-z0-9._:-]{8,128}$/.test(String(p.submission_id))||
     !/^jill:customer:reply:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(String(p.operation_id))||
     !/^[1-9][0-9]?$/.test(String(p.expected_revision))||
     !['send','receipt'].includes(p.mode)||!text||text.trim()!==text||text.length>500||
     !/^[a-f0-9]{64}$/.test(sig))return failed('forbidden');
  const secret=String(PropertiesService.getScriptProperties()
    .getProperty('JILL_CUSTOM_ORDER_GATEWAY_SECRET')||'');
  if(secret.length<32)return failed('forbidden');
  const canonical=['customer_reply_v1','jill-work.myshopify.com',gid,
    p.submission_id,p.operation_id,String(p.expected_revision),ts,nonce,p.mode,JSON.stringify(text)].join('\n');
  const expected=Utilities.computeHmacSha256Signature(canonical,secret)
    .map(function(v){return ('0'+((v+256)%256).toString(16)).slice(-2);}).join('');
  if(!constantTimeEqual_(sig,expected))return failed('forbidden');
  try {
    const result=jillCustomOrderMerchantUpdateAsActor_({
      submission_id:String(p.submission_id),operation_id:String(p.operation_id),
      expected_revision:Number(p.expected_revision),customer_status:'received',
      internal_status:'none',public_note:text,internal_note:'',handoff_reference:''
    },'shopify:WORK:customer:'+gid.split('/').pop(),gid,p.mode==='receipt');
    return json_({version:1,operation:'custom_order.account.reply.result',ok:true,
      submission_id:p.submission_id,operation_id:p.operation_id,
      revision:result.revision,duplicate:result.duplicate});
  }catch(error){
    const message=String(error&&error.message||'');
    if(message.indexOf('updated elsewhere')>=0)return failed('stale_revision');
    if(message.indexOf('receipt not found')>=0)return failed('receipt_not_found');
    if(message.indexOf('thread closed')>=0)return failed('thread_closed');
    if(message.indexOf('history full')>=0)return failed('history_full');
    if(message.indexOf('forbidden')>=0)return failed('forbidden');
    return failed('reply_unconfirmed');
  }
}
function jillWorkMerchantThread_(e) {
  const failed=function(){return json_({version:1,
    operation:'custom_order.merchant.thread.result',ok:false,error:{code:'thread_unavailable'}});};
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true||
     PropertiesService.getScriptProperties().getProperty('JILL_WORK_CONVERSATION_ENABLED')!=='true')return failed();
  const p=e&&e.parameter||{};
  const keys=['jill_order_merchant_thread','shop','submission_id',
    'jill_hq_read_ts','jill_hq_read_nonce','jill_hq_read_sig'];
  if(Object.keys(p).length!==keys.length||keys.some(function(k){
    return !e.parameters||!Array.isArray(e.parameters[k])||e.parameters[k].length!==1;
  }))return failed();
  const ts=String(p.jill_hq_read_ts||''),nonce=String(p.jill_hq_read_nonce||'');
  const id=String(p.submission_id||''),sig=String(p.jill_hq_read_sig||'');
  const secret=String(PropertiesService.getScriptProperties().getProperty('JILL_HQ_MERCHANT_READ_SECRET')||'');
  if(p.shop!=='jill-work.myshopify.com'||secret.length<32||
     !/^[0-9]{13}$/.test(ts)||Math.abs(Date.now()-Number(ts))>60000||
     !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(nonce)||
     !/^[A-Za-z0-9._:-]{8,128}$/.test(id)||!/^[a-f0-9]{64}$/.test(sig))return failed();
  const expected=Utilities.computeHmacSha256Signature(
    ['merchant_thread_v1','jill-work.myshopify.com',id,ts,nonce].join('\n'),secret)
    .map(function(v){return ('0'+((v+256)%256).toString(16)).slice(-2);}).join('');
  if(!constantTimeEqual_(sig,expected))return failed();
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try {
    const ss=SpreadsheetApp.openById(JILL.SHEET_ID);
    const source=jillWorkHqReadOnlySheet_(ss,JILL.SHEET_NAME,HEADERS);
    const events=jillWorkHqReadOnlySheet_(ss,JILL_CUSTOM_WORKFLOW.EVENTS_SHEET,JILL_CUSTOM_WORKFLOW.HEADERS);
    if(source.getLastRow()>51||events.getLastRow()>501)return failed();
    const row=findSubmissionRow_(source,id);if(!row)return failed();
    const raw=String(source.getRange(row,HEADERS.indexOf('raw_payload')+1).getValue()||'');
    const history=jillCustomOrderEventsFor_(events,id);
    return json_({version:1,operation:'custom_order.merchant.thread.result',ok:true,
      thread:jillCustomOrderPublicThread_(id,history,raw)});
  }catch{return failed();}finally{lock.releaseLock();}
}
/* END WORK CUSTOM ORDER CONVERSATION */

/* WORK HQ MERCHANT READ V1 — canonical QA only; NO HTTP WRITES
   This is a separate HMAC from customer account reads and checkout submissions.
   Only the isolated QA /exec deployment can process it. It requires a distinct
   JILL_HQ_MERCHANT_READ_SECRET Script Property (32+ chars).
   No user identity from the form, no cross-shop source, no PII in responses.
*/
const JILL_WORK_HQ_CACHE_KEY='jill:work:hq:merchant:summary:v2';
const JILL_WORK_HQ_CACHE_SECONDS=15;

function jillWorkHqMerchantReadVerified_(e) {
  if(JILL_REWARDS_RUNTIME!=='WORK' || JILL_CUSTOM_ORDER_SANDBOX!==true)
    return false;
  const p=e&&e.parameter||{};
  if(String(p.jill_order_merchant_list||'')!=='1' ||
     String(p.shop||'')!=='jill-work.myshopify.com')return false;
  const ts=String(p.jill_hq_read_ts||'');
  const nonce=String(p.jill_hq_read_nonce||'');
  const sig=String(p.jill_hq_read_sig||'').toLowerCase();
  if(!/^[0-9]{13}$/.test(ts) || Math.abs(Date.now()-Number(ts))>120000 ||
     !/^[A-Za-z0-9_-]{32}$/.test(nonce) ||
     !/^[a-f0-9]{64}$/.test(sig))return false;
  const secret=String(PropertiesService.getScriptProperties()
    .getProperty('JILL_HQ_MERCHANT_READ_SECRET')||'');
  if(secret.length<32)return false;
  const message=['merchant_list_v1','jill-work.myshopify.com',ts,nonce].join('\n');
  const expected=Utilities.computeHmacSha256Signature(message,secret)
    .map(function(value){
      return ('0'+((value+256)%256).toString(16)).slice(-2);
    }).join('');
  return constantTimeEqual_(sig,expected);
}

function jillWorkHqReadOnlySheet_(ss,name,expected) {
  const sheet=ss.getSheetByName(name);
  if(!sheet)throw new Error('Missing canonical read sheet.');
  const headers=sheet.getRange(1,1,1,expected.length).getValues()[0];
  if(JSON.stringify(headers)!==JSON.stringify(expected))
    throw new Error('Canonical read sheet headers drifted.');
  return sheet;
}

function jillWorkHqCanonicalList_() {
  // NEVER call setupJill(), getSheet_() or jillCustomOrderEventsSheet_()
  // here: those helpers may create sheets. This handler is strictly read-only.
  if(JILL_REWARDS_RUNTIME!=='WORK' || JILL_CUSTOM_ORDER_SANDBOX!==true)
    throw new Error('Merchant list is WORK QA only.');
  const ss=SpreadsheetApp.openById(JILL.SHEET_ID);
  const intake=jillWorkHqReadOnlySheet_(ss,JILL.SHEET_NAME,HEADERS);
  const events=jillWorkHqReadOnlySheet_(
    ss,JILL_CUSTOM_WORKFLOW.EVENTS_SHEET,JILL_CUSTOM_WORKFLOW.HEADERS);
  const count=intake.getLastRow()-1;
  const eventCount=events.getLastRow()-1;
  if(count<0 || count>50 || eventCount<0 || eventCount>500)
    throw new Error('Canonical source exceeds bounded list.');
  const entries=count?intake.getRange(2,1,count,HEADERS.length).getValues():[];
  const historyRows=eventCount?events.getRange(
    2,1,eventCount,JILL_CUSTOM_WORKFLOW.HEADERS.length).getValues():[];
  const histories={};
  historyRows.forEach(function(row) {
    const id=String(row[1]||'');
    if(!/^[A-Za-z0-9._:-]{8,128}$/.test(id))
      throw new Error('Malformed event source ID.');
    if(!histories[id])histories[id]=[];
    const list=histories[id];
    const revision=Number(row[2]);
    if(!Number.isSafeInteger(revision)||revision!==list.length+1 ||
       JILL_CUSTOM_WORKFLOW.STATUSES.indexOf(String(row[3]))===-1 ||
       JILL_CUSTOM_WORKFLOW.INTERNAL.indexOf(String(row[4]))===-1)
      throw new Error('Invalid merchant event history.');
    const updated=new Date(row[9]);
    if(!Number.isFinite(updated.getTime()))
      throw new Error('Invalid event time.');
    list.push({revision:revision,customer_status:String(row[3]),
      internal_status:String(row[4]),updated_at:updated.toISOString()});
  });
  const ids={};
  const records=entries.map(function(row) {
    const id=String(row[HEADERS.indexOf('submission_id')]||'').trim();
    if(!/^[A-Za-z0-9._:-]{8,128}$/.test(id) ||
       Object.prototype.hasOwnProperty.call(ids,id))
      throw new Error('Invalid or repeated intake ID.');
    ids[id]=true;
    const raw=String(row[HEADERS.indexOf('raw_payload')]||'');
    const payload=JSON.parse(raw);
    if(!payload || payload.version!==1 ||
       payload.operation!=='custom_order.submit' ||
       payload.submission_id!==id ||
       !Array.isArray(payload.items) ||
       payload.items.length<1 || payload.items.length>500)
      throw new Error('Invalid immutable Custom Order payload.');
    const submitted=new Date(row[HEADERS.indexOf('submitted_at')]);
    const supplied=new Date(payload.submitted_at);
    if(!Number.isFinite(submitted.getTime()) ||
       submitted.getTime()!==supplied.getTime())
      throw new Error('Intake timestamp mismatch.');
    const history=histories[id]||[];
    if(!history.length)throw new Error('Missing canonical event log.');
    const latest=history[history.length-1];
    const planning=payload.planning||{};
    const date=planning.date_needed===undefined?'':planning.date_needed;
    const fulfillment=planning.fulfillment===undefined?'':planning.fulfillment;
    if(typeof date!=='string' ||
       (date!=='' && !/^\d{4}-\d{2}-\d{2}$/.test(date)) ||
       !['','pickup','shipping'].includes(fulfillment))
      throw new Error('Invalid canonical planning.');
    return {
      submission_id:id,revision:latest.revision,
      customer_status:latest.customer_status,
      internal_status:latest.internal_status,
      submitted_at:submitted.toISOString(),updated_at:latest.updated_at,
      date_needed:date,fulfillment:fulfillment,item_count:payload.items.length
    };
  });
  return {version:1,operation:'custom_order.merchant.list.result',
    ok:true,shop:'jill-work.myshopify.com',complete:true,records:records};
}

function jillWorkHqMerchantList_(e) {
  const failure=function(code){return json_({
    version:1,operation:'custom_order.merchant.list.result',
    ok:false,error:{code:code,retryable:false}
  });};
  if(!jillWorkHqMerchantReadVerified_(e))
    return failure('unauthorized');
  const lock=LockService.getScriptLock();
  try{
    lock.waitLock(10000);
    const cache=CacheService.getScriptCache();
    const prior=cache.get(JILL_WORK_HQ_CACHE_KEY);
    if(prior) {
      try {
        const saved=JSON.parse(prior);
        if(saved&&saved.version===1&&
           saved.operation==='custom_order.merchant.list.result' &&
           saved.ok===true && saved.complete===true &&
           saved.shop==='jill-work.myshopify.com' &&
           Array.isArray(saved.records) && saved.records.length<=50 &&
           saved.records.every(function(row){
             return row&&Object.keys(row).sort().join(',')===
               'customer_status,date_needed,fulfillment,internal_status,item_count,revision,submission_id,submitted_at,updated_at' &&
               /^[A-Za-z0-9._:-]{8,128}$/.test(row.submission_id) &&
               Number.isSafeInteger(row.revision)&&row.revision>=1&&row.revision<=100 &&
               JILL_CUSTOM_WORKFLOW.STATUSES.indexOf(row.customer_status)>=0 &&
               JILL_CUSTOM_WORKFLOW.INTERNAL.indexOf(row.internal_status)>=0 &&
               Number.isSafeInteger(row.item_count)&&row.item_count>=1&&row.item_count<=500 &&
               ['','pickup','shipping'].indexOf(row.fulfillment)>=0 &&
               typeof row.date_needed==='string' &&
               (row.date_needed===''||/^\d{4}-\d{2}-\d{2}$/.test(row.date_needed)) &&
               typeof row.submitted_at==='string'&&
               Number.isFinite(Date.parse(row.submitted_at)) &&
               typeof row.updated_at==='string'&&
               Number.isFinite(Date.parse(row.updated_at));
           }))return json_(saved);
      } catch(_ignored) {}
      // Discard corrupt or unexpected cache without exposing its contents.
      cache.remove(JILL_WORK_HQ_CACHE_KEY);
    }
    const fresh=jillWorkHqCanonicalList_();
    cache.put(JILL_WORK_HQ_CACHE_KEY,JSON.stringify(fresh),
      JILL_WORK_HQ_CACHE_SECONDS);
    return json_(fresh);
  } catch(err) {
    return failure('private_read_unavailable');
  } finally {
    try{lock.releaseLock();}catch(_ignored){}
  }
}
/* END WORK HQ MERCHANT READ V1 */

/* WORK HQ EXACT REQUEST DETAIL V1 — QA-ONLY, READ-ONLY
   Full original submission is returned to the authenticated WORK Worker,
   never directly to customer accounts. This endpoint is absent from the
   pinned deployed QA v7 until separately reviewed/released. It must NOT
   create sheets, append events, resolve private files or modify raw intake.
*/
function jillWorkHqMerchantDetailVerified_(e) {
  if(JILL_REWARDS_RUNTIME!=='WORK' || JILL_CUSTOM_ORDER_SANDBOX!==true)
    return false;
  const p=e&&e.parameter||{};
  const multiple=e&&e.parameters||{};
  const expected=['jill_order_merchant_detail','shop','submission_id',
    'jill_hq_read_ts','jill_hq_read_nonce','jill_hq_read_sig'];
  if(Object.keys(p).length!==expected.length ||
     !expected.every(function(k){
       return Object.prototype.hasOwnProperty.call(p,k) &&
         (!multiple[k] || multiple[k].length===1);
     }) || String(p.jill_order_merchant_detail)!=='1' ||
     String(p.shop)!=='jill-work.myshopify.com')
    return false;
  const id=String(p.submission_id||'');
  const ts=String(p.jill_hq_read_ts||'');
  const nonce=String(p.jill_hq_read_nonce||'');
  const sig=String(p.jill_hq_read_sig||'').toLowerCase();
  if(!/^[A-Za-z0-9._:-]{8,128}$/.test(id) ||
     !/^[0-9]{13}$/.test(ts) ||
     Math.abs(Date.now()-Number(ts))>120000 ||
     !/^[A-Za-z0-9_-]{32}$/.test(nonce) ||
     !/^[a-f0-9]{64}$/.test(sig))
    return false;
  const secret=String(PropertiesService.getScriptProperties()
    .getProperty('JILL_HQ_MERCHANT_READ_SECRET')||'');
  if(secret.length<32)return false;
  const message=['merchant_detail_v1','jill-work.myshopify.com',
    id,ts,nonce].join('\n');
  const expectedSig=Utilities.computeHmacSha256Signature(message,secret)
    .map(function(v){return ('0'+((v+256)%256).toString(16)).slice(-2);})
    .join('');
  return constantTimeEqual_(sig,expectedSig);
}
function jillWorkHqCanonicalDetail_(id) {
  if(JILL_REWARDS_RUNTIME!=='WORK' || JILL_CUSTOM_ORDER_SANDBOX!==true)
    throw new Error('wrong_runtime');
  const ss=SpreadsheetApp.openById(JILL.SHEET_ID);
  const intake=jillWorkHqReadOnlySheet_(ss,JILL.SHEET_NAME,HEADERS);
  const events=jillWorkHqReadOnlySheet_(ss,
    JILL_CUSTOM_WORKFLOW.EVENTS_SHEET,JILL_CUSTOM_WORKFLOW.HEADERS);
  const count=intake.getLastRow()-1;
  const eventCount=events.getLastRow()-1;
  if(count<0||count>50||eventCount<0||eventCount>500)
    throw new Error('source_limit');
  const idColumn=HEADERS.indexOf('submission_id');
  const rawColumn=HEADERS.indexOf('raw_payload');
  const submittedColumn=HEADERS.indexOf('submitted_at');
  const ids=count?intake.getRange(2,1,count,HEADERS.length).getValues():[];
  const matches=ids.filter(function(row){
    return String(row[idColumn]||'')===id;
  });
  if(matches.length!==1)return null;
  const raw=String(matches[0][rawColumn]||'');
  // Prevent oversized raw payload from crossing the Worker boundary.
  if(!raw||raw.length>262144)throw new Error('raw_limit');
  const payload=JSON.parse(raw);
  if(!payload||payload.version!==1||
     payload.operation!=='custom_order.submit'||payload.submission_id!==id ||
     !Array.isArray(payload.items)||payload.items.length<1||
     payload.items.length>500)
    throw new Error('bad_raw');
  const submitted=new Date(matches[0][submittedColumn]);
  const payloadTime=new Date(payload.submitted_at);
  if(!Number.isFinite(submitted.getTime())||
     submitted.getTime()!==payloadTime.getTime())
    throw new Error('time_conflict');
  const history=eventCount?events.getRange(2,1,eventCount,
    JILL_CUSTOM_WORKFLOW.HEADERS.length).getValues():[];
  let revision=0;
  history.forEach(function(row){
    if(String(row[1]||'')!==id)return;
    const n=Number(row[2]);
    if(!Number.isSafeInteger(n)||n!==revision+1||n>100||
       JILL_CUSTOM_WORKFLOW.STATUSES.indexOf(String(row[3]))===-1||
       JILL_CUSTOM_WORKFLOW.INTERNAL.indexOf(String(row[4]))===-1)
      throw new Error('bad_event_revision');
    revision=n;
  });
  if(revision<1)throw new Error('missing_event');
  return {version:1,operation:'custom_order.merchant.detail.source.result',
    ok:true,shop:'jill-work.myshopify.com',submission_id:id,
    revision:revision,raw_payload:raw};
}
function jillWorkHqMerchantDetail_(e) {
  const failed=function(code){
    return json_({version:1,
      operation:'custom_order.merchant.detail.source.result',
      ok:false,error:{code:code,retryable:false}});
  };
  if(!jillWorkHqMerchantDetailVerified_(e))return failed('unauthorized');
  try {
    const detail=jillWorkHqCanonicalDetail_(
      String(e.parameter.submission_id));
    return detail?json_(detail):failed('not_found');
  } catch (_ignored) {
    // No raw data, source IDs beyond the signed request, email or stack.
    return failed('private_read_unavailable');
  }
}
/* END WORK HQ EXACT REQUEST DETAIL V1 */



/* WORK HQ MERCHANT COMMAND V1 — QA ONLY; SEPARATE WRITE SECRET.
   Production LIVE and Rewards WORK MUST reject every request here.
   Accepted writes append exactly one canonical CustomOrderEvents event via
   the SAME existing CAS/domain helper as the authorized spreadsheet desk.
   Customer-visible public notes already flow to My JILL through the
   verified, owner-scoped account timeline.
   Email is only QUEUED here, never sent; QA manifest has no mail scopes.
*/
const JILL_WORK_HQ_OUTBOX=Object.freeze({
  SHEET:'CustomOrderMailOutbox',
  HEADERS:['operation_id','submission_id','revision','recipient_email',
    'subject','body','state','created_at','updated_at']
});
function jillWorkHqMerchantCommandVerified_(e) {
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true)
    return false;
  const p=e&&e.parameter||{};
  if(String(p.jill_order_merchant_command||'')!=='1' ||
     String(p.shop||'')!=='jill-work.myshopify.com')return false;
  const ts=String(p.jill_hq_write_ts||'');
  const nonce=String(p.jill_hq_write_nonce||'');
  const sig=String(p.jill_hq_write_sig||'').toLowerCase();
  const staff=String(p.jill_hq_write_staff||'');
  if(!/^[0-9]{13}$/.test(ts)||Math.abs(Date.now()-Number(ts))>120000||
     !/^[A-Za-z0-9_-]{32}$/.test(nonce)||
     !/^[a-f0-9]{64}$/.test(sig)||!/^[1-9][0-9]*$/.test(staff))
    return false;
  const secret=String(PropertiesService.getScriptProperties()
    .getProperty('JILL_HQ_MERCHANT_WRITE_SECRET')||'');
  if(secret.length<32)return false;
  const fields=[
    'merchant_command_v1','jill-work.myshopify.com',ts,nonce,
    String(p.kind||''),String(p.operation_id||''),
    String(p.submission_id||''),String(p.expected_revision||''),
    String(p.current_status||''),String(p.customer_status||''),
    String(p.internal_status||''),String(p.public_note||''),
    String(p.internal_note||''),String(p.handoff_reference||''),staff
  ];
  const expected=Utilities.computeHmacSha256Signature(fields.join('\n'),secret)
    .map(function(value){
      return ('0'+((value+256)%256).toString(16)).slice(-2);
    }).join('');
  if(!constantTimeEqual_(sig,expected))return false;
  // Apps Script parameter returns one value when duplicates are submitted.
  // Refuse ambiguous duplicate signed fields before any mutation.
  const required=['jill_order_merchant_command','shop','jill_hq_write_ts',
    'jill_hq_write_nonce','jill_hq_write_sig','jill_hq_write_staff',
    'kind','operation_id','submission_id','expected_revision',
    'current_status','customer_status','internal_status','public_note',
    'internal_note','handoff_reference'];
  return !required.some(function(key){
    return !e.parameters||!Array.isArray(e.parameters[key])||
      e.parameters[key].length!==1;
  });
}
function jillWorkHqMailOutbox_(ss) {
  let sheet=ss.getSheetByName(JILL_WORK_HQ_OUTBOX.SHEET);
  if(!sheet) {
    sheet=ss.insertSheet(JILL_WORK_HQ_OUTBOX.SHEET);
    sheet.getRange(1,1,1,JILL_WORK_HQ_OUTBOX.HEADERS.length)
      .setValues([JILL_WORK_HQ_OUTBOX.HEADERS]);
    sheet.setFrozenRows(1);
  }
  const headers=sheet.getRange(1,1,1,JILL_WORK_HQ_OUTBOX.HEADERS.length)
    .getValues()[0];
  if(JSON.stringify(headers)!==JSON.stringify(JILL_WORK_HQ_OUTBOX.HEADERS))
    throw new Error('Email outbox header mismatch.');
  return sheet;
}
function jillWorkHqQueueEmail_(command,revision) {
  // Outbox is a private WORK QA ledger, not a deliverability guarantee.
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss=SpreadsheetApp.openById(JILL.SHEET_ID);
    const intake=jillWorkHqReadOnlySheet_(ss,JILL.SHEET_NAME,HEADERS);
    const events=jillWorkHqReadOnlySheet_(
      ss,JILL_CUSTOM_WORKFLOW.EVENTS_SHEET,JILL_CUSTOM_WORKFLOW.HEADERS);
    const count=intake.getLastRow()-1;
    if(count<1||count>50)throw new Error('No bounded intake.');
    const rows=intake.getRange(2,1,count,HEADERS.length).getValues();
    const matches=rows.filter(function(row){
      return String(row[HEADERS.indexOf('submission_id')])===command.submission_id;
    });
    if(matches.length!==1)throw new Error('Email recipient not uniquely verified.');
    const email=String(matches[0][HEADERS.indexOf('email')]||'')
      .trim().toLowerCase();
    const raw=JSON.parse(String(matches[0][HEADERS.indexOf('raw_payload')]||''));
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||
       String(raw&&raw.customer&&raw.customer.email||'').toLowerCase()!==email)
      throw new Error('Original recipient integrity check failed.');
    // Bind pending email to a REAL committed event, never a proposed edit.
    const history=jillCustomOrderEventsFor_(events,command.submission_id);
    const found=history.find(function(event){
      return event.event_id===command.operation_id &&
        event.revision===revision &&
        event.public_note===command.public_note;
    });
    if(!found)throw new Error('Email not backed by canonical event.');
    const outbox=jillWorkHqMailOutbox_(ss);
    const countOut=outbox.getLastRow()-1;
    if(countOut>1000)throw new Error('Email outbox full.');
    const rowsOut=countOut?outbox.getRange(
      2,1,countOut,JILL_WORK_HQ_OUTBOX.HEADERS.length).getValues():[];
    const previous=rowsOut.filter(function(row){
      return String(row[0])===command.operation_id;
    });
    if(previous.length>1)throw new Error('Duplicate email outbox operations.');
    if(previous.length===1) {
      if(String(previous[0][1])!==command.submission_id ||
         Number(previous[0][2])!==revision ||
         String(previous[0][3])!==email||
         String(previous[0][5])!==command.public_note)
        throw new Error('Email outbox idempotency conflict.');
      return 'queued';
    }
    const at=new Date().toISOString();
    outbox.appendRow([command.operation_id,command.submission_id,revision,
      email,'JILL — Custom Order update',command.public_note,'QUEUED',at,at]);
    SpreadsheetApp.flush();
    return 'queued';
  } finally {lock.releaseLock();}
}
function jillWorkHqMerchantCommand_(e) {
  const failed=function(code){return json_({
    version:1,operation:'custom_order.merchant.command.result',
    ok:false,error:{code:code,retryable:code==='stale_revision'}
  });};
  if(!jillWorkHqMerchantCommandVerified_(e))return failed('unauthorized');
  const p=e.parameter;
  const command={
    operation_id:String(p.operation_id||''),
    submission_id:String(p.submission_id||''),
    expected_revision:Number(p.expected_revision),
    customer_status:String(p.customer_status||''),
    internal_status:String(p.internal_status||''),
    public_note:String(p.public_note||''),
    internal_note:String(p.internal_note||''),
    handoff_reference:String(p.handoff_reference||'')
  };
  const kind=String(p.kind||'');
  if(!['status','message'].includes(kind) ||
     !/^jill:hq:(?:status|message):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
       .test(command.operation_id) ||
     !/^[A-Za-z0-9._:-]{8,128}$/.test(command.submission_id) ||
     !Number.isSafeInteger(command.expected_revision)||
     command.expected_revision<1||command.expected_revision>99 ||
     JILL_CUSTOM_WORKFLOW.STATUSES.indexOf(String(p.current_status||''))<0 ||
     JILL_CUSTOM_WORKFLOW.STATUSES.indexOf(command.customer_status)<0 ||
     JILL_CUSTOM_WORKFLOW.INTERNAL.indexOf(command.internal_status)<0 ||
     command.public_note.length>500||command.internal_note.length>2000 ||
     command.handoff_reference.length>256)
    return failed('invalid_command');
  if(command.operation_id.indexOf('jill:hq:'+kind+':')!==0)
    return failed('invalid_command');
  if(kind==='message'&&
     (command.customer_status!==String(p.current_status)||
      !command.public_note.trim()||command.internal_note||
      command.handoff_reference))return failed('invalid_command');
  // The signed previous status is only a UI hint, not an authority: the
  // canonical workflow CAS and transition evaluator make the final decision.
  try {
    const actor='shopify:WORK:staff:'+String(p.jill_hq_write_staff);
    const outcome=jillCustomOrderMerchantUpdateAsActor_(command,actor);
    const emailStatus=kind==='message'?
      jillWorkHqQueueEmail_(command,outcome.revision):'not_requested';
    return json_({version:1,operation:'custom_order.merchant.command.result',
      ok:true,submission_id:command.submission_id,
      operation_id:command.operation_id,revision:outcome.revision,
      customer_status:command.customer_status,
      duplicate:Boolean(outcome.duplicate),email_status:emailStatus});
  } catch(err) {
    const msg=String(err&&err.message||'');
    if(msg.indexOf('updated elsewhere')>=0)return failed('stale_revision');
    if(msg.indexOf('status transition')>=0)return failed('invalid_transition');
    return failed('command_unconfirmed');
  }
}
// Editor-only WORK QA commissioning diagnostic. It NEVER installs a key,
// changes event history, sends email, or prints secret values.
function jillWorkHqQaWritePreflight() {
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX!==true)
    throw new Error('WORK_HQ_WRITE_PREFLIGHT: wrong_runtime');
  const props=PropertiesService.getScriptProperties();
  const write=String(props.getProperty('JILL_HQ_MERCHANT_WRITE_SECRET')||'');
  const read=String(props.getProperty('JILL_HQ_MERCHANT_READ_SECRET')||'');
  const configured=write.length>=48 && write!==read;
  // Even an improperly configured key cannot cause mutation by diagnostic.
  const list=jillWorkHqCanonicalList_();
  const result={
    scope:'WORK_CUSTOM_ORDERS_QA',write_key_configured:configured,
    canonical_requests:list.records.length,mail_delivery_enabled:false,
  };
  Logger.log('WORK_HQ_WRITE_PREFLIGHT: '+JSON.stringify(result));
  if(!configured)throw new Error('WORK_HQ_WRITE_PREFLIGHT: write_key_missing');
  return result;
}
/* END WORK HQ MERCHANT COMMAND V1 */


/* WORK HQ QA DIAGNOSTIC V1
   Visible in the Apps Script editor function dropdown (no trailing "_").
   WORK QA-only; uses the existing strict canonical read and prints ONLY a
   bounded record count, configuration-presence boolean and safe error code.
   It does not call setupJill, append/modify sheet rows or log raw payloads.
   It is an editor-only diagnostic, not a public doGet/doPost operation.
*/
function jillWorkHqQaReadDiagnostic() {
  if (JILL_REWARDS_RUNTIME !== 'WORK' || JILL_CUSTOM_ORDER_SANDBOX !== true)
    throw new Error('WORK_HQ_QA_DIAGNOSTIC: wrong_runtime');
  const hasKey = String(PropertiesService.getScriptProperties()
    .getProperty('JILL_HQ_MERCHANT_READ_SECRET') || '').length >= 32;
  Logger.log('WORK_HQ_QA_DIAGNOSTIC: read_key_configured=' + hasKey);
  try {
    const result = jillWorkHqCanonicalList_();
    if (!result || result.ok !== true || result.complete !== true ||
        !Array.isArray(result.records) || result.records.length > 50)
      throw new Error('Invalid canonical merchant projection.');
    Logger.log('WORK_HQ_QA_DIAGNOSTIC: PASS request_count=' +
      result.records.length);
    return true;
  } catch (error) {
    const message = String(error && error.message || '');
    let code = 'unknown_read_failure';
    if (message === 'Missing canonical read sheet.')
      code = 'missing_canonical_sheet';
    else if (message === 'Canonical read sheet headers drifted.')
      code = 'header_mismatch';
    else if (message === 'Canonical source exceeds bounded list.')
      code = 'source_over_limit';
    else if (message === 'Malformed event source ID.')
      code = 'invalid_event_id';
    else if (message === 'Invalid merchant event history.')
      code = 'invalid_event_sequence';
    else if (message === 'Invalid event time.')
      code = 'invalid_event_timestamp';
    else if (message === 'Invalid or repeated intake ID.')
      code = 'invalid_submission_id';
    else if (message === 'Invalid immutable Custom Order payload.')
      code = 'invalid_submission_payload';
    else if (message === 'Intake timestamp mismatch.')
      code = 'submission_timestamp_mismatch';
    else if (message === 'Missing canonical event log.')
      code = 'missing_event_history';
    else if (message === 'Invalid canonical planning.')
      code = 'invalid_order_planning';
    else if (message === 'Invalid canonical merchant projection.')
      code = 'invalid_projection';
    else if (error && error.name === 'SyntaxError')
      code = 'invalid_payload_json';
    // Never include exception text or stack here; they can contain PII.
    Logger.log('WORK_HQ_QA_DIAGNOSTIC: FAIL code=' + code);
    throw new Error('WORK_HQ_QA_DIAGNOSTIC: ' + code);
  }
}
/* END WORK HQ QA DIAGNOSTIC V1 */




// Run this function in the isolated QA Apps Script editor BEFORE any
// web-app deployment. It is read-only and never emits secret values.
function jillCustomOrderQaPreflight() {
  if (JILL_REWARDS_RUNTIME !== 'WORK' || JILL_CUSTOM_ORDER_SANDBOX !== true) {
    throw new Error('QA preflight refused: this is not the isolated Custom Order WORK runtime.');
  }
  const props=PropertiesService.getScriptProperties();
  const secret=String(props.getProperty('JILL_CUSTOM_ORDER_GATEWAY_SECRET')||'');
  if (secret.length < 32) {
    throw new Error('QA gateway secret is missing or too short.');
  }
  const allowed=String(props.getProperty(JILL_CUSTOM_WORKFLOW.ADMIN_PROPERTY)||'')
    .toLowerCase().split(',').map(function(x){return x.trim();}).filter(Boolean);
  const operator=String(Session.getActiveUser().getEmail()||'').toLowerCase().trim();
  if (!operator || allowed.indexOf(operator)===-1) {
    throw new Error('QA operator identity does not match the authorized Google account.');
  }
  if (!JILL.SHEET_ID || !JILL.SHEET_NAME) {
    throw new Error('QA spreadsheet is not configured.');
  }
  const spreadsheet=SpreadsheetApp.openById(JILL.SHEET_ID);
  [
    {name:JILL.SHEET_NAME,headers:HEADERS},
    {name:JILL_CUSTOM_WORKFLOW.EVENTS_SHEET,headers:JILL_CUSTOM_WORKFLOW.HEADERS},
    {name:JILL_CUSTOM_ORDER_DESK.SHEET,headers:JILL_CUSTOM_ORDER_DESK.HEADERS},
  ].forEach(function(entry) {
    const sheet=spreadsheet.getSheetByName(entry.name);
    if (!sheet) throw new Error('Missing QA sheet: '+entry.name);
    const actual=sheet.getRange(1,1,1,entry.headers.length).getValues()[0];
    if (JSON.stringify(actual)!==JSON.stringify(entry.headers)) {
      throw new Error('QA spreadsheet header mismatch in '+entry.name);
    }
  });
  const result={
    ok:true,
    scope:'WORK_CUSTOM_ORDERS_QA',
    gateway_secret_configured:true,
    merchant_operator_authorized:true,
    qa_sheet_headers_verified:true,
  };
  Logger.log(JSON.stringify(result));
  return result;
}

/* END CUSTOM ORDER WORKFLOW V1 */

/* ---------------------------
   JILL REWARDS
---------------------------- */

const JILL_REWARD_TIERS = {
  10: { value: 5, minimum: 25 },
  20: { value: 12, minimum: 50 },
  35: { value: 25, minimum: 100 },
  50: { value: 40, minimum: 150 }
};

const JILL_REWARDS_ENGINE_VERSION = '13';
const JILL_REWARDS_RUNTIME = 'LIVE';

function assertJillRewardsRuntimeTarget_() {
  // The LIVE build remains unchanged. The WORK build replaces the literal
  // runtime constant during packaging and fails closed before any Shopify API.
  if (JILL_REWARDS_RUNTIME !== 'WORK') return;
  const props = PropertiesService.getScriptProperties();
  const shop = normalizeShopDomain_(clean_(props.getProperty('SHOPIFY_SHOP')));
  const app = clean_(props.getProperty('SHOPIFY_CLIENT_ID'));
  if (shop !== 'jill-work.myshopify.com' || app !== 'f8e1ebdbae84490dc8ea5b133637e6c0') {
    throw new Error('WORK Rewards target mismatch. Refusing all Shopify credentials and writes.');
  }
}

const JILL_REWARDS_BUILD_SHA = '__JILL_REWARDS_BUILD_SHA__';
const JILL_REWARD_SPEND_CENTS_PER_POINT = 1000;
const JILL_REWARD_COUPON_DAYS = 30;
const JILL_REWARD_USAGE_LIMIT = 1;
const JILL_REWARD_APPLIES_ONCE_PER_CUSTOMER = true;
const JILL_REWARD_ORDER_STACKING = false;
const JILL_REWARD_PRODUCT_STACKING = false;
const JILL_REWARD_SHIPPING_STACKING = false;
const JILL_REWARDS_SWEEP_HANDLER = 'processPendingJillRewardRequests';
const JILL_REWARDS_SWEEP_CURSOR_PROPERTY = 'JILL_REWARDS_SWEEP_CURSOR';
const JILL_REWARDS_SWEEP_PAGE_SIZE = 100;
const JILL_REWARDS_SWEEP_MAX_PAGES_PER_RUN = 5;
const JILL_REWARDS_DELETED_DISCOUNT_QUEUE_PROPERTY = 'JILL_REWARDS_DELETED_DISCOUNT_QUEUE';
const JILL_REWARDS_DELETED_DISCOUNT_PAGE_SIZE = 100;
const JILL_REWARDS_DELETED_DISCOUNT_MAX_PAGES_PER_RUN = 5;
const JILL_REWARDS_LAST_SWEEP_PROPERTY = 'JILL_REWARDS_LAST_SWEEP';
const JILL_REWARDS_SWEEP_HEALTH_MAX_AGE_MS = 5 * 60 * 1000;
const JILL_REWARDS_INFRA_CHECK_PROPERTY = 'JILL_REWARDS_INFRA_CHECK_AT';
const JILL_REWARDS_INFRA_CHECK_MS = 5 * 60 * 1000;
const JILL_REWARD_SUBSCRIPTIONS = [
  { topic: 'ORDERS_PAID', key: 'orders_paid' },
  { topic: 'REFUNDS_CREATE', key: 'refunds_create' },
  { topic: 'ORDERS_CANCELLED', key: 'orders_cancelled' },
  { topic: 'ORDERS_EDITED', key: 'orders_edited' },
  { topic: 'CUSTOMERS_UPDATE', key: 'customers_update' },
  { topic: 'DISCOUNTS_DELETE', key: 'discounts_delete' }
];

function setupJillRewards() {
  if (JILL_CUSTOM_ORDER_SANDBOX) {
    throw new Error('Rewards setup is forbidden in the Custom Order QA project.');
  }
  assertJillRewardsRuntimeTarget_();
  const infrastructure = ensureJillRewardsInfrastructure_(true);
  const reconciliation = processPendingJillRewardRequests();

  const result = {
    ok: true,
    engine_version: JILL_REWARDS_ENGINE_VERSION,
    build_sha: JILL_REWARDS_BUILD_SHA,
    created: infrastructure.created,
    updated: infrastructure.updated,
    existing: infrastructure.existing,
    webhook_url: rewardsBaseUrl_(),
    sweep_trigger: infrastructure.sweep_trigger,
    reconciliation: reconciliation
  };

  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

function ensureJillRewardsInfrastructure_(force) {
  const props = PropertiesService.getScriptProperties();
  const now = Date.now();
  const lastCheck = Number(
    props.getProperty(JILL_REWARDS_INFRA_CHECK_PROPERTY) || 0
  );

  if (!force && lastCheck && now - lastCheck < JILL_REWARDS_INFRA_CHECK_MS) {
    return {
      ok: true,
      checked: false,
      throttled: true,
      created: [],
      updated: [],
      existing: [],
      sweep_trigger: 'recently verified'
    };
  }

  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(10000);

    // Re-check after obtaining the lock so concurrent watchdog calls cannot
    // create duplicate subscriptions.
    const lockedNow = Date.now();
    const lockedLastCheck = Number(
      props.getProperty(JILL_REWARDS_INFRA_CHECK_PROPERTY) || 0
    );

    if (
      !force &&
      lockedLastCheck &&
      lockedNow - lockedLastCheck < JILL_REWARDS_INFRA_CHECK_MS
    ) {
      return {
        ok: true,
        checked: false,
        throttled: true,
        created: [],
        updated: [],
        existing: [],
        sweep_trigger: 'recently verified'
      };
    }

    const created = [];
    const updated = [];
    const existing = [];

    JILL_REWARD_SUBSCRIPTIONS.forEach(function(item) {
      const uri = rewardsWebhookUri_(item.key);
      const found = findRewardsWebhook_(item.topic, uri);

      if (found) {
        if (clean_(found.uri) === uri) {
          existing.push(item.topic);
        } else {
          updateRewardsWebhook_(found.id, uri);
          updated.push(item.topic);
        }
        return;
      }

      createRewardsWebhook_(item.topic, uri);
      created.push(item.topic);
    });

    const sweepTrigger = ensureJillRewardsSweepTrigger_();
    props.setProperty(
      JILL_REWARDS_INFRA_CHECK_PROPERTY,
      String(lockedNow)
    );

    const result = {
      ok: true,
      checked: true,
      throttled: false,
      created: created,
      updated: updated,
      existing: existing,
      sweep_trigger: sweepTrigger
    };

    Logger.log(
      'JILL Rewards infrastructure check: ' + JSON.stringify(result)
    );
    return result;
  } finally {
    try {
      lock.releaseLock();
    } catch (err) {}
  }
}

function ensureJillRewardsSweepTrigger_() {
  const matching = ScriptApp.getProjectTriggers().filter(function(trigger) {
    return trigger.getHandlerFunction() === JILL_REWARDS_SWEEP_HANDLER;
  });

  matching.slice(1).forEach(function(trigger) {
    ScriptApp.deleteTrigger(trigger);
  });

  if (!matching.length) {
    ScriptApp.newTrigger(JILL_REWARDS_SWEEP_HANDLER)
      .timeBased()
      .everyMinutes(1)
      .create();
    return 'created (every minute)';
  }

  return 'already installed (every minute)';
}

// Safe manual test button in Apps Script. The installed time trigger calls the
// same worker every minute, so a metafield-only redemption request cannot get
// stranded even if Shopify does not emit CUSTOMERS_UPDATE for that write.
function runJillRewardsSweep() {
  if (JILL_CUSTOM_ORDER_SANDBOX) {
    throw new Error('Rewards sweeps are forbidden in the Custom Order QA project.');
  }
  return processPendingJillRewardRequests();
}

// External fail-safe used by GitHub Actions. If Shopify ever drops a
// shop-specific webhook, or the Google minute trigger is removed, this call
// reinstalls the missing infrastructure and reconciles customer wallets.
function jillRewardsInfrastructureHealth_() {
  const subscriptions = JILL_REWARD_SUBSCRIPTIONS.map(function(item) {
    const uri = rewardsWebhookUri_(item.key);
    const found = findRewardsWebhook_(item.topic, uri);
    return {
      topic: item.topic,
      ok: Boolean(found && clean_(found.uri) === uri)
    };
  });

  const triggerCount = ScriptApp.getProjectTriggers().filter(function(trigger) {
    return trigger.getHandlerFunction() === JILL_REWARDS_SWEEP_HANDLER;
  }).length;
  const verified = subscriptions.filter(function(item) {
    return item.ok;
  }).length;

  return {
    ok:
      verified === JILL_REWARD_SUBSCRIPTIONS.length &&
      triggerCount === 1,
    webhook_subscriptions_expected: JILL_REWARD_SUBSCRIPTIONS.length,
    webhook_subscriptions_verified: verified,
    webhook_auth_mode: 'topic_scoped_query_secret_v2',
    standard_hmac_verified: false,
    sweep_trigger_count: triggerCount,
    sweep_trigger_ok: triggerCount === 1
  };
}

function jillRewardsSweepHealth_() {
  const raw = clean_(
    PropertiesService.getScriptProperties().getProperty(
      JILL_REWARDS_LAST_SWEEP_PROPERTY
    )
  );

  if (!raw) {
    return {
      ok: false,
      last_sweep_at: null,
      age_ms: null,
      fresh: false
    };
  }

  let snapshot;
  try {
    snapshot = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      last_sweep_at: null,
      age_ms: null,
      fresh: false
    };
  }

  const completedAt = Date.parse(snapshot.completed_at || '');
  const ageMs = Number.isFinite(completedAt)
    ? Math.max(0, Date.now() - completedAt)
    : null;
  const fresh =
    ageMs !== null &&
    ageMs <= JILL_REWARDS_SWEEP_HEALTH_MAX_AGE_MS;

  return {
    ok: fresh && snapshot.ok === true,
    last_sweep_at: snapshot.completed_at || null,
    age_ms: ageMs,
    fresh: fresh,
    customers_scanned: Number(snapshot.customers_scanned) || 0,
    requests_processed: Number(snapshot.requests_processed) || 0,
    wallets_normalized: Number(snapshot.wallets_normalized) || 0,
    deletion_queue_depth: Number(snapshot.deletion_queue_depth) || 0
  };
}

// Public endpoint owner: health only. This must never create triggers, repair
// webhooks, synchronize promotions, process redemptions or mutate wallets.
function runJillRewardsWatchdog_() {
  const infrastructure = jillRewardsInfrastructureHealth_();
  const promotions = jillPublicPromotionsHealth_();
  const sweep = jillRewardsSweepHealth_();
  const deletionQueue = rewardDeletedDiscountQueue_();

  return {
    ok:
      infrastructure.ok === true &&
      promotions.ok === true &&
      sweep.ok === true,
    watchdog: true,
    engine_version: JILL_REWARDS_ENGINE_VERSION,
    build_sha: JILL_REWARDS_BUILD_SHA,
    infrastructure: infrastructure,
    sweep: sweep,
    promotions: promotions,
    deletion_queue_depth: deletionQueue.length
  };
}

function processPendingJillRewardRequests() {
  // Self-heal the webhook layer every few minutes from the same minute trigger.
  // This means manual admin coupon deletion does not depend on someone
  // remembering to rerun setupJillRewards().
  try {
    ensureJillRewardsInfrastructure_(false);
  } catch (infraErr) {
    console.error(
      'JILL Rewards infrastructure self-heal failed: ' +
      (infraErr && infraErr.stack ? infraErr.stack : infraErr)
    );
  }

  try {
    ensureJillPublicPromotionsHealthy_(false);
  } catch (promotionsErr) {
    console.error(
      'JILL public promotions maintenance failed: ' +
      (promotionsErr && promotionsErr.stack ? promotionsErr.stack : promotionsErr)
    );
  }

  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(10000);

    const props = PropertiesService.getScriptProperties();
    const cursorStart =
      clean_(props.getProperty(JILL_REWARDS_SWEEP_CURSOR_PROPERTY)) || null;
    let after = cursorStart;
    let scanned = 0;
    let processed = 0;
    let normalized = 0;
    let pagesScanned = 0;
    let cycleComplete = false;
    let cursorRecovered = false;

    const query = `
      query JillRewardsSweep($first: Int!, $after: String) {
        customers(first: $first, after: $after) {
          nodes {
            id
            pointsBalance: metafield(
              namespace: "jill_rewards",
              key: "points_balance"
            ) {
              value
              compareDigest
            }
            pointsEarned: metafield(
              namespace: "jill_rewards",
              key: "points_earned_lifetime"
            ) {
            manualAdjustments: metafield(
              namespace: "jill_rewards",
              key: "manual_adjustments"
            ) { value compareDigest }
              value
              compareDigest
            }
            pointsRedeemed: metafield(
              namespace: "jill_rewards",
              key: "points_redeemed_lifetime"
            ) {
              value
              compareDigest
            }
            redeemRequestPoints: metafield(
              namespace: "jill_rewards",
              key: "redeem_request_points"
            ) {
              value
              compareDigest
            }
            redeemRequestNonce: metafield(
              namespace: "jill_rewards",
              key: "redeem_request_nonce"
            ) {
              value
              compareDigest
            }
            coupons: metafield(
              namespace: "jill_rewards",
              key: "coupons"
            ) {
              value
              compareDigest
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    `;

    while (pagesScanned < JILL_REWARDS_SWEEP_MAX_PAGES_PER_RUN) {
      let data;

      try {
        data = shopifyGraphQL_(query, {
          first: JILL_REWARDS_SWEEP_PAGE_SIZE,
          after: after
        });
      } catch (pageErr) {
        // Shopify cursors can become invalid after enough customer churn.
        // A stored cursor is only an optimization/progress marker, never
        // authoritative business state, so recover once from the beginning.
        if (after && pagesScanned === 0 && !cursorRecovered) {
          console.error(
            'JILL Rewards sweep cursor reset after Shopify rejected cursor: ' +
            (pageErr && pageErr.stack ? pageErr.stack : pageErr)
          );
          props.deleteProperty(JILL_REWARDS_SWEEP_CURSOR_PROPERTY);
          after = null;
          cursorRecovered = true;
          continue;
        }
        throw pageErr;
      }

      const connection = data.customers || {};
      const customers = connection.nodes || [];

      customers.forEach(function(customer) {
        scanned += 1;

        const requestedPoints = rewardInt_(customer.redeemRequestPoints);
        const nonce = clean_(
          customer.redeemRequestNonce && customer.redeemRequestNonce.value
        );
        const pendingNonce = nonce && nonce.indexOf('consumed:') !== 0;

        try {
          if (requestedPoints > 0 && pendingNonce) {
            const result = processRewardRequest_(customer.id, nonce);
            if (result && result.coupon) processed += 1;
            return;
          }

          // Housekeeping: legacy/malformed requests created without a nonce
          // must never strand the customer in a permanent pending state.
          if (requestedPoints > 0 && !pendingNonce) {
            clearRewardRequest_(customer);
            return;
          }

          if (normalizeRewardWalletForCustomer_(customer)) {
            normalized += 1;
          }
        } catch (err) {
          console.error(
            'JILL Rewards sweep customer ' + customer.id + ': ' +
            (err && err.stack ? err.stack : err)
          );

          // A deterministic backend failure must never leave the customer
          // trapped in a permanent pending state. processRewardRequest_
          // already rolls back a newly-created discount if the state write
          // fails, so clearing the request here is safe.
          try {
            clearRewardRequest_(customer);
          } catch (clearErr) {
            console.error(
              'JILL Rewards sweep clear failed ' + customer.id + ': ' +
              (clearErr && clearErr.stack ? clearErr.stack : clearErr)
            );
          }
        }
      });

      pagesScanned += 1;

      const pageInfo = connection.pageInfo || {};
      const hasNextPage = Boolean(pageInfo.hasNextPage);
      const nextCursor = clean_(pageInfo.endCursor) || null;

      if (!hasNextPage) {
        props.deleteProperty(JILL_REWARDS_SWEEP_CURSOR_PROPERTY);
        after = null;
        cycleComplete = true;
        break;
      }

      if (!nextCursor || nextCursor === after) {
        throw new Error(
          'JILL Rewards sweep pagination returned an invalid next cursor.'
        );
      }

      // Commit traversal progress only after the page has been handled. If
      // execution stops before this point, the same page is safely revisited.
      props.setProperty(JILL_REWARDS_SWEEP_CURSOR_PROPERTY, nextCursor);
      after = nextCursor;
    }

    const cursorEnd =
      clean_(props.getProperty(JILL_REWARDS_SWEEP_CURSOR_PROPERTY)) || null;

    const deletedDiscountQueue = processDeletedRewardDiscountQueue_();

    const result = {
      ok: true,
      scanned: scanned,
      processed: processed,
      normalized: normalized,
      pages_scanned: pagesScanned,
      page_size: JILL_REWARDS_SWEEP_PAGE_SIZE,
      max_pages_per_run: JILL_REWARDS_SWEEP_MAX_PAGES_PER_RUN,
      cursor_start: cursorStart,
      cursor_end: cursorEnd,
      cursor_recovered: cursorRecovered,
      cycle_complete: cycleComplete,
      deleted_discount_queue: deletedDiscountQueue
    };

    props.setProperty(
      JILL_REWARDS_LAST_SWEEP_PROPERTY,
      JSON.stringify({
        ok: true,
        completed_at: new Date().toISOString(),
        customers_scanned: scanned,
        requests_processed: processed,
        wallets_normalized: normalized,
        deletion_queue_depth:
          deletedDiscountQueue && Number(deletedDiscountQueue.queue_depth)
            ? Number(deletedDiscountQueue.queue_depth)
            : 0
      })
    );

    Logger.log(JSON.stringify(result, null, 2));
    return result;
  } finally {
    try {
      lock.releaseLock();
    } catch (err) {}
  }
}

function rewardWebhookSubscriptionForKey_(topicKey) {
  const key = clean_(topicKey);

  return JILL_REWARD_SUBSCRIPTIONS.find(function(item) {
    return item && item.key === key;
  }) || null;
}

function rewardWebhookSecret_(topicKey) {
  const subscription = rewardWebhookSubscriptionForKey_(topicKey);

  if (!subscription) {
    throw new Error('Unsupported JILL Rewards webhook topic.');
  }

  const props = PropertiesService.getScriptProperties();
  const clientSecret = clean_(props.getProperty('SHOPIFY_CLIENT_SECRET'));

  if (!clientSecret) {
    throw new Error(
      'Missing SHOPIFY_CLIENT_SECRET Script Property for JILL Rewards.'
    );
  }

  return fingerprint_(
    'jill-rewards-webhook-v2|' + subscription.key + '|' + clientSecret
  ).slice(0, 48);
}

function rewardsBaseUrl_() {
  // Always use the public production /exec deployment. ScriptApp can return
  // /dev when setup is launched from the editor, which Shopify cannot use.
  return shopifyOAuthRedirectUri_();
}

function rewardsWebhookUri_(topicKey) {
  return (
    rewardsBaseUrl_() +
    '?jill_rewards_hook=' +
    encodeURIComponent(rewardWebhookSecret_(topicKey)) +
    '&jill_rewards_topic=' +
    encodeURIComponent(topicKey)
  );
}

function findRewardsWebhook_(topic, uri) {
  const query = `
    query FindJillRewardsWebhooks($topic: WebhookSubscriptionTopic!) {
      webhookSubscriptions(first: 50, topics: [$topic]) {
        nodes {
          id
          topic
          uri
        }
      }
    }
  `;

  const data = shopifyGraphQL_(query, { topic: topic });
  const nodes =
    data.webhookSubscriptions && data.webhookSubscriptions.nodes
      ? data.webhookSubscriptions.nodes
      : [];

  const exact = nodes.find(function(node) {
    return clean_(node.uri) === uri;
  });

  if (exact) return exact;

  return nodes.find(function(node) {
    const nodeUri = clean_(node.uri);
    return (
      nodeUri.indexOf('jill_rewards_hook=') !== -1 &&
      nodeUri.indexOf('jill_rewards_topic=') !== -1
    );
  }) || null;
}

function updateRewardsWebhook_(id, uri) {
  const mutation = `
    mutation UpdateJillRewardsWebhook($id: ID!, $uri: String!) {
      webhookSubscriptionUpdate(
        id: $id,
        webhookSubscription: { uri: $uri, format: JSON }
      ) {
        webhookSubscription { id topic uri }
        userErrors { field message }
      }
    }
  `;

  const data = shopifyGraphQL_(mutation, { id: id, uri: uri });
  const payload = data.webhookSubscriptionUpdate || {};
  const errors = payload.userErrors || [];

  if (errors.length) {
    throw new Error(
      'Shopify webhookSubscriptionUpdate: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }

  return payload.webhookSubscription || null;
}

function createRewardsWebhook_(topic, uri) {
  const mutation = `
    mutation CreateJillRewardsWebhook(
      $topic: WebhookSubscriptionTopic!,
      $uri: String!
    ) {
      webhookSubscriptionCreate(
        topic: $topic,
        webhookSubscription: { uri: $uri, format: JSON }
      ) {
        webhookSubscription { id topic uri }
        userErrors { field message }
      }
    }
  `;

  const data = shopifyGraphQL_(mutation, { topic: topic, uri: uri });
  const payload = data.webhookSubscriptionCreate || {};
  const errors = payload.userErrors || [];

  if (errors.length) {
    throw new Error(
      'Shopify webhookSubscriptionCreate: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }

  return payload.webhookSubscription || null;
}

function handleJillRewardsWebhook_(e) {
  const topic = clean_(
    e && e.parameter ? e.parameter.jill_rewards_topic : ''
  );
  const payload = parsePayload_(e);

  if (!topic) {
    throw new Error('Missing JILL Rewards webhook topic.');
  }

  if (!rewardWebhookSubscriptionForKey_(topic)) {
    throw new Error('Unsupported JILL Rewards webhook topic.');
  }

  if (topic === 'customers_update') {
    const customerId = clean_(payload.admin_graphql_api_id);

    if (!customerId) {
      throw new Error('Customer update webhook did not include a customer ID.');
    }

    processRewardRequest_(customerId);

    return json_({ ok: true, rewards: true, topic: topic });
  }

  if (topic === 'discounts_delete') {
    const discountId = clean_(payload.admin_graphql_api_id);

    if (!discountId) {
      throw new Error('Discount delete webhook did not include a discount ID.');
    }

    const queued = enqueueDeletedRewardDiscount_(discountId);

    return json_({
      ok: true,
      rewards: true,
      topic: topic,
      discount_id: discountId,
      queued: queued.queued,
      already_queued: queued.already_queued,
      queue_depth: queued.queue_depth
    });
  }

  let orderId = '';

  if (topic === 'refunds_create') {
    const numericOrderId = clean_(payload.order_id);
    if (numericOrderId) {
      orderId = 'gid://shopify/Order/' + numericOrderId;
    }
  } else {
    orderId = clean_(payload.admin_graphql_api_id);
  }

  if (!orderId) {
    throw new Error('Rewards webhook did not include an order ID.');
  }

  const allowInitialCredit = topic === 'orders_paid';
  reconcileRewardsOrder_(orderId, allowInitialCredit);

  return json_({
    ok: true,
    rewards: true,
    topic: topic,
    order_id: orderId
  });
}

function reconcileRewardsOrder_(orderId, allowInitialCredit) {
  const query = `
    query JillRewardsOrder($id: ID!) {
      order: node(id: $id) {
        ... on Order {
          id
          cancelledAt
          displayFinancialStatus
          customer {
            id
            pointsBalance: metafield(
              namespace: "jill_rewards",
              key: "points_balance"
            ) { value compareDigest }
            eligibleSpend: metafield(
              namespace: "jill_rewards",
              key: "eligible_spend_cents"
            ) { value compareDigest }
            pointsEarned: metafield(
              namespace: "jill_rewards",
              key: "points_earned_lifetime"
            ) { value compareDigest }
            manualAdjustments: metafield(
              namespace: "jill_rewards",
              key: "manual_adjustments"
            ) { value compareDigest }
            pointsRedeemed: metafield(
              namespace: "jill_rewards",
              key: "points_redeemed_lifetime"
            ) { value compareDigest }
            coupons: metafield(
              namespace: "jill_rewards",
              key: "coupons"
            ) { value compareDigest }
          }
          creditedCents: metafield(
            namespace: "jill_rewards",
            key: "credited_cents"
          ) { value compareDigest }
          lineItems(first: 250) {
            nodes {
              isGiftCard
              currentQuantity
              discountedUnitPriceAfterAllDiscountsSet {
                shopMoney { amount currencyCode }
              }
            }
          }
          discountApplications(first: 20) {
            nodes {
              __typename
              ... on DiscountCodeApplication { code }
            }
          }
        }
      }
    }
  `;

  const data = shopifyGraphQL_(query, { id: orderId });
  const order = data.order;

  if (!order || !order.id || !order.customer || !order.customer.id) {
    return { ok: true, skipped: 'No customer-linked order' };
  }

  const previousCreditedCents = rewardInt_(order.creditedCents);

  // Only orders/paid can establish initial program credit. Refund/edit events
  // for historical pre-program orders must never pull those orders into Rewards.
  if (!allowInitialCredit && previousCreditedCents <= 0) {
    return { ok: true, skipped: 'Order was never credited' };
  }

  let eligibleCents = 0;

  if (!order.cancelledAt) {
    const lines =
      order.lineItems && order.lineItems.nodes
        ? order.lineItems.nodes
        : [];

    lines.forEach(function(line) {
      if (!line || line.isGiftCard) return;

      const money =
        line.discountedUnitPriceAfterAllDiscountsSet &&
        line.discountedUnitPriceAfterAllDiscountsSet.shopMoney;

      if (!money || money.currencyCode !== 'USD') return;

      // Shopify currentQuantity excludes refunded and removed units.
      // This per-unit amount accounts for product and order discounts;
      // multiplying by currentQuantity excludes refunded/removed units.
      // Shopify describes this per-unit price as approximate, so round
      // the surviving line total once to cents.
      const remaining = Math.max(0, Number(line.currentQuantity) || 0);
      const unitAmount = Number(money.amount);
      if (!Number.isFinite(unitAmount)) {
        throw new Error('Invalid discounted Shopify line-item unit amount.');
      }
      eligibleCents += Math.round(unitAmount * remaining * 100);
    });
  }

  eligibleCents = Math.max(0, Math.round(eligibleCents));

  const deltaCents = eligibleCents - previousCreditedCents;
  const customer = order.customer;
  const priorSpend = rewardInt_(customer.eligibleSpend);
  const newSpend = Math.max(0, priorSpend + deltaCents);
  const newEarned = Math.floor(
    newSpend / JILL_REWARD_SPEND_CENTS_PER_POINT
  );

  const now = new Date();
  const originalWallet = rewardWallet_(customer.coupons);
  const wallet = normalizeRewardCoupons_(originalWallet, now);
  let walletChanged =
    JSON.stringify(originalWallet) !== JSON.stringify(wallet);

  if (markRewardCouponsUsedInWallet_(wallet, order, now)) {
    walletChanged = true;
  }

  const adjustedEarned = rewardAdjustedEarned_(customer,newEarned);
  const solvency = revokeActiveRewardsForSolvency_(wallet, adjustedEarned, now);
  if (solvency.revoked_points > 0) {
    walletChanged = true;
  }

  const newRedeemed = rewardCommittedPoints_(wallet, now);
  const newBalance = Math.max(0, adjustedEarned - newRedeemed);

  const ledgerChanged =
    deltaCents !== 0 ||
    previousCreditedCents !== eligibleCents ||
    rewardInt_(customer.pointsEarned) !== newEarned ||
    rewardInt_(customer.pointsRedeemed) !== newRedeemed ||
    rewardInt_(customer.pointsBalance) !== newBalance ||
    walletChanged;

  if (ledgerChanged) {
    setRewardLedger_(
      customer,
      order,
      newSpend,
      newEarned,
      newRedeemed,
      newBalance,
      eligibleCents,
      wallet
    );
  }

  return {
    ok: true,
    engine_version: JILL_REWARDS_ENGINE_VERSION,
    order_id: order.id,
    eligible_cents: eligibleCents,
    delta_cents: deltaCents,
    points_earned: newEarned,
    points_committed: newRedeemed,
    points_balance: newBalance,
    revoked_points: solvency.revoked_points
  };
}

function setRewardLedger_(
  customer,
  order,
  newSpend,
  newEarned,
  newRedeemed,
  newBalance,
  eligibleCents,
  wallet
) {
  const metafields = [
    rewardMetafieldInput_(
      customer.id,
      'points_balance',
      'number_integer',
      newBalance,
      customer.pointsBalance
    ),
    rewardMetafieldInput_(
      customer.id,
      'eligible_spend_cents',
      'number_integer',
      newSpend,
      customer.eligibleSpend
    ),
    rewardMetafieldInput_(
      customer.id,
      'points_earned_lifetime',
      'number_integer',
      newEarned,
      customer.pointsEarned
    ),
    rewardMetafieldInput_(
      customer.id,
      'points_redeemed_lifetime',
      'number_integer',
      newRedeemed,
      customer.pointsRedeemed
    ),
    rewardMetafieldInput_(
      customer.id,
      'coupons',
      'json',
      JSON.stringify(wallet || []),
      customer.coupons
    ),
    rewardMetafieldInput_(
      order.id,
      'credited_cents',
      'number_integer',
      eligibleCents,
      order.creditedCents
    )
  ];

  setRewardMetafields_(metafields);
}

function processRewardRequest_(customerId, expectedNonce) {
  let customer = getRewardsCustomer_(customerId);

  if (!customer || !customer.id) return null;

  const requestedPoints = rewardInt_(customer.redeemRequestPoints);
  const nonce = clean_(
    customer.redeemRequestNonce && customer.redeemRequestNonce.value
  );

  if (requestedPoints <= 0) {
    return null;
  }

  if (!nonce || nonce.indexOf('consumed:') === 0) {
    clearRewardRequest_(customer);
    return { ok: true, skipped: 'Malformed or already-consumed reward request' };
  }

  if (expectedNonce && nonce !== expectedNonce) {
    return { ok: true, skipped: 'Stale redemption request' };
  }

  const tier = JILL_REWARD_TIERS[requestedPoints];
  if (!tier) {
    clearRewardRequest_(customer);
    return { ok: true, skipped: 'Unsupported reward tier' };
  }

  // Reconcile Shopify coupon truth before approving a new spend of points.
  normalizeRewardWalletForCustomer_(customer);
  customer = getRewardsCustomer_(customerId);

  const latestRequestedPoints = rewardInt_(customer.redeemRequestPoints);
  const latestNonce = clean_(
    customer.redeemRequestNonce && customer.redeemRequestNonce.value
  );

  if (latestRequestedPoints !== requestedPoints || latestNonce !== nonce) {
    return { ok: true, skipped: 'Reward request changed during reconciliation' };
  }

  const balance = rewardInt_(customer.pointsBalance);
  if (balance < requestedPoints) {
    clearRewardRequest_(customer);
    return { ok: true, skipped: 'Insufficient points' };
  }

  const now = new Date();
  const wallet = normalizeRewardCoupons_(
    rewardWallet_(customer.coupons),
    now
  );
  const existingTierCoupon = wallet.find(function(coupon) {
    return (
      rewardCouponIsActive_(coupon, now) &&
      Number(coupon.points) === requestedPoints
    );
  });

  if (existingTierCoupon) {
    clearRewardRequest_(customer);
    return {
      ok: true,
      skipped: 'Active reward already exists for this tier',
      coupon: existingTierCoupon
    };
  }

  // Claim the nonce first. The final transaction deliberately does NOT write
  // this metafield again, avoiding a stale compareDigest after the claim.
  consumeRewardRequest_(customer, nonce);

  let discount = null;

  try {
    discount = createRewardDiscount_(customer, requestedPoints, tier);

    const createdAt = new Date();
    const coupon = {
      engine_version: JILL_REWARDS_ENGINE_VERSION,
      points: requestedPoints,
      value: tier.value,
      minimum: tier.minimum,
      code: discount.code,
      discount_id: discount.id,
      created_at: createdAt.toISOString(),
      expires_at: new Date(
        createdAt.getTime() + JILL_REWARD_COUPON_DAYS * 24 * 60 * 60 * 1000
      ).toISOString(),
      status: 'active',
      request_nonce: nonce
    };

    const updatedWallet = wallet.concat([coupon]);
    const committed = rewardCommittedPoints_(updatedWallet, createdAt);
    const earned = rewardAdjustedEarned_(customer);
    const expectedBalance = Math.max(0, earned - committed);

    setRewardMetafields_([
      rewardMetafieldInput_(
        customer.id,
        'points_balance',
        'number_integer',
        expectedBalance,
        customer.pointsBalance
      ),
      rewardMetafieldInput_(
        customer.id,
        'points_redeemed_lifetime',
        'number_integer',
        committed,
        customer.pointsRedeemed
      ),
      rewardMetafieldInput_(
        customer.id,
        'coupons',
        'json',
        JSON.stringify(updatedWallet),
        customer.coupons
      ),
      rewardMetafieldInput_(
        customer.id,
        'redeem_request_points',
        'number_integer',
        0,
        customer.redeemRequestPoints
      )
    ]);

    return {
      ok: true,
      engine_version: JILL_REWARDS_ENGINE_VERSION,
      coupon: coupon,
      points_balance: expectedBalance
    };
  } catch (err) {
    if (discount && discount.id) {
      try {
        deleteRewardDiscountIfPresent_(discount.id);
      } catch (rollbackErr) {
        console.error(
          'JILL Rewards discount rollback failed ' + discount.id + ': ' +
          (rollbackErr && rollbackErr.stack ? rollbackErr.stack : rollbackErr)
        );
      }
    }

    try {
      const latestCustomer = getRewardsCustomer_(customer.id);
      if (latestCustomer && latestCustomer.id) {
        clearRewardRequest_(latestCustomer);
      }
    } catch (clearErr) {
      console.error(
        'JILL Rewards request rollback failed ' + customer.id + ': ' +
        (clearErr && clearErr.stack ? clearErr.stack : clearErr)
      );
    }

    throw err;
  }
}

function getRewardsCustomer_(customerId) {
  const query = `
    query JillRewardsCustomer($id: ID!) {
      customer: node(id: $id) {
        ... on Customer {
          id
          pointsBalance: metafield(
            namespace: "jill_rewards",
            key: "points_balance"
          ) { value compareDigest }
          pointsEarned: metafield(
            namespace: "jill_rewards",
            key: "points_earned_lifetime"
          ) { value compareDigest }
          manualAdjustments: metafield(
            namespace: "jill_rewards",
            key: "manual_adjustments"
          ) { value compareDigest }
          pointsRedeemed: metafield(
            namespace: "jill_rewards",
            key: "points_redeemed_lifetime"
          ) { value compareDigest }
          redeemRequestPoints: metafield(
            namespace: "jill_rewards",
            key: "redeem_request_points"
          ) { value compareDigest }
          redeemRequestNonce: metafield(
            namespace: "jill_rewards",
            key: "redeem_request_nonce"
          ) { value compareDigest }
          coupons: metafield(
            namespace: "jill_rewards",
            key: "coupons"
          ) { value compareDigest }
        }
      }
    }
  `;

  const data = shopifyGraphQL_(query, { id: customerId });
  return data.customer || null;
}

function consumeRewardRequest_(customer, nonce) {
  const mutation = `
    mutation ConsumeJillRewardRequest($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id key value compareDigest }
        userErrors { field message code }
      }
    }
  `;

  const inputs = [
    rewardMetafieldInput_(
      customer.id,
      'redeem_request_nonce',
      'single_line_text_field',
      'consumed:' + nonce,
      customer.redeemRequestNonce
    )
  ];

  const data = shopifyGraphQL_(mutation, { metafields: inputs });
  const payload = data.metafieldsSet || {};
  const errors = payload.userErrors || [];

  if (errors.length) {
    throw new Error(
      'Shopify reward request claim: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }

  return payload.metafields || [];
}

function clearRewardRequest_(customer) {
  if (!customer || !customer.id) return;

  const nonce = clean_(
    customer.redeemRequestNonce && customer.redeemRequestNonce.value
  );

  setRewardMetafields_([
    rewardMetafieldInput_(
      customer.id,
      'redeem_request_points',
      'number_integer',
      0,
      customer.redeemRequestPoints
    ),
    rewardMetafieldInput_(
      customer.id,
      'redeem_request_nonce',
      'single_line_text_field',
      nonce && nonce.indexOf('consumed:') === 0
        ? nonce
        : (nonce ? 'consumed:' + nonce : 'consumed:cleared'),
      customer.redeemRequestNonce
    )
  ]);
}

function createRewardDiscount_(customer, points, tier) {
  const code = rewardCode_(tier.value);
  const startsAt = new Date().toISOString();
  const endsAt = new Date(
    Date.now() + JILL_REWARD_COUPON_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const mutation = `
    mutation CreateJillRewardDiscount($input: DiscountCodeBasicInput!) {
      discountCodeBasicCreate(basicCodeDiscount: $input) {
        codeDiscountNode {
          id
          codeDiscount {
            ... on DiscountCodeBasic {
              title
              codes(first: 1) { nodes { code } }
            }
          }
        }
        userErrors { field message code }
      }
    }
  `;

  const input = {
    title: 'JILL Rewards - $' + tier.value + ' OFF - ' + customer.id,
    code: code,
    startsAt: startsAt,
    endsAt: endsAt,
    context: {
      customers: { add: [customer.id] }
    },
    customerGets: {
      value: {
        discountAmount: {
          amount: String(tier.value),
          appliesOnEachItem: false
        }
      },
      items: { all: true }
    },
    minimumRequirement: {
      subtotal: { greaterThanOrEqualToSubtotal: String(tier.minimum) }
    },
    usageLimit: JILL_REWARD_USAGE_LIMIT,
    appliesOncePerCustomer: JILL_REWARD_APPLIES_ONCE_PER_CUSTOMER,
    combinesWith: {
      orderDiscounts: JILL_REWARD_ORDER_STACKING,
      productDiscounts: JILL_REWARD_PRODUCT_STACKING,
      shippingDiscounts: JILL_REWARD_SHIPPING_STACKING
    }
  };

  const data = shopifyGraphQL_(mutation, { input: input });
  const payload = data.discountCodeBasicCreate || {};
  const errors = payload.userErrors || [];

  if (errors.length) {
    throw new Error(
      'Shopify discountCodeBasicCreate: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }

  const node = payload.codeDiscountNode;
  const codeDiscount = node && node.codeDiscount;
  const codeNode =
    codeDiscount && codeDiscount.codes && codeDiscount.codes.nodes
      ? codeDiscount.codes.nodes[0]
      : null;

  if (!node || !node.id || !codeNode || !codeNode.code) {
    throw new Error('Shopify did not return the created JILL reward coupon.');
  }

  return {
    id: node.id,
    code: codeNode.code
  };
}

function deleteRewardDiscount_(discountId) {
  const mutation = `
    mutation DeleteJillRewardDiscount($id: ID!) {
      discountCodeDelete(id: $id) {
        deletedCodeDiscountId
        userErrors { field message code }
      }
    }
  `;

  const data = shopifyGraphQL_(mutation, { id: discountId });
  const payload = data.discountCodeDelete || {};
  const errors = payload.userErrors || [];

  if (errors.length) {
    throw new Error(
      'Shopify discountCodeDelete: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }

  return payload.deletedCodeDiscountId || discountId;
}

function rewardWallet_(metafield) {
  if (!metafield || !metafield.value) return [];

  try {
    const parsed = JSON.parse(metafield.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    throw new Error(
      'Invalid JILL Rewards coupon wallet JSON: ' + String(err)
    );
  }
}

function normalizeRewardCoupons_(wallet, now) {
  const currentTime = (now || new Date()).getTime();

  return (Array.isArray(wallet) ? wallet : []).map(function(raw) {
    const coupon = Object.assign({}, raw || {});
    const status = clean_(coupon.status).toLowerCase();

    if (!status) coupon.status = 'active';

    if (
      clean_(coupon.status).toLowerCase() === 'active' &&
      coupon.expires_at &&
      Date.parse(coupon.expires_at) <= currentTime
    ) {
      coupon.status = 'expired';
      coupon.expired_at = coupon.expired_at || new Date(currentTime).toISOString();
    }

    return coupon;
  });
}

function rewardCouponStatus_(coupon, now) {
  if (!coupon) return 'revoked';

  const raw = clean_(coupon.status).toLowerCase() || 'active';
  if (raw === 'used' || raw === 'expired' || raw === 'revoked') return raw;

  const expiresAt = Date.parse(coupon.expires_at || '');
  if (Number.isFinite(expiresAt) && expiresAt <= (now || new Date()).getTime()) {
    return 'expired';
  }

  return 'active';
}

function rewardCouponIsActive_(coupon, now) {
  return rewardCouponStatus_(coupon, now) === 'active';
}

function rewardCommittedPoints_(wallet, now) {
  return (Array.isArray(wallet) ? wallet : []).reduce(function(total, coupon) {
    const status = rewardCouponStatus_(coupon, now || new Date());
    if (status === 'revoked') return total;
    if (status !== 'active' && status !== 'used' && status !== 'expired') {
      return total;
    }
    return total + Math.max(0, Number(coupon && coupon.points) || 0);
  }, 0);
}

function rewardDiscountSnapshots_(discountIds) {
  const ids = (Array.isArray(discountIds) ? discountIds : [])
    .map(function(id) { return clean_(id); })
    .filter(Boolean);

  if (!ids.length) return {};

  const query = `
    query JillRewardDiscountIntegrity($ids: [ID!]!) {
      nodes(ids: $ids) {
        id
        ... on DiscountCodeNode {
          codeDiscount {
            __typename
            ... on DiscountCodeBasic {
              status
              endsAt
              usageLimit
              appliesOncePerCustomer
              asyncUsageCount
              combinesWith {
                orderDiscounts
                productDiscounts
                shippingDiscounts
              }
              context {
                __typename
                ... on DiscountCustomers {
                  customers { id }
                }
              }
              customerGets {
                items {
                  __typename
                  ... on AllDiscountItems { allItems }
                }
                value {
                  __typename
                  ... on DiscountAmount {
                    amount { amount currencyCode }
                    appliesOnEachItem
                  }
                }
              }
              minimumRequirement {
                __typename
                ... on DiscountMinimumSubtotal {
                  greaterThanOrEqualToSubtotal {
                    amount
                    currencyCode
                  }
                }
              }
              codes(first: 5) { nodes { code } }
            }
          }
        }
      }
    }
  `;

  const data = shopifyGraphQL_(query, { ids: ids });
  const snapshots = {};

  (data.nodes || []).forEach(function(node) {
    if (!node || !node.id || !node.codeDiscount) return;
    snapshots[node.id] = node.codeDiscount;
  });

  return snapshots;
}

function rewardDiscountIntegrity_(snapshot, coupon, customerId, now) {
  if (!snapshot) return { ok: false, reason: 'missing' };
  if (snapshot.__typename !== 'DiscountCodeBasic') {
    return { ok: false, reason: 'wrong_discount_type' };
  }

  if (Number(snapshot.asyncUsageCount || 0) > 0) {
    return { ok: true, used: true };
  }

  const currentTime = (now || new Date()).getTime();
  const endsAt = Date.parse(snapshot.endsAt || '');
  const expectedEndsAt = Date.parse(coupon.expires_at || '');
  const expirationGraceMs = 2 * 60 * 1000;
  const expirationAligned =
    Number.isFinite(endsAt) &&
    Number.isFinite(expectedEndsAt) &&
    Math.abs(endsAt - expectedEndsAt) <= expirationGraceMs;

  // A normal 30-day expiry consumes the points. If Shopify says the reward
  // expired materially earlier than the wallet's canonical expiry, treat it
  // as an altered unusable coupon so reconciliation revokes it and releases
  // the reserved points instead of making the customer pay for admin damage.
  if (
    snapshot.status === 'EXPIRED' ||
    (Number.isFinite(endsAt) && endsAt <= currentTime)
  ) {
    if (
      Number.isFinite(expectedEndsAt) &&
      expectedEndsAt > currentTime + expirationGraceMs
    ) {
      return { ok: false, reason: 'premature_expiration' };
    }

    if (!expirationAligned) {
      return { ok: false, reason: 'expiration_policy' };
    }

    return { ok: true, expired: true };
  }

  if (snapshot.status !== 'ACTIVE') {
    return { ok: false, reason: 'status_' + clean_(snapshot.status).toLowerCase() };
  }

  const tier = JILL_REWARD_TIERS[Math.max(0, Number(coupon && coupon.points) || 0)];
  if (!tier) return { ok: false, reason: 'unsupported_tier' };

  const codes = snapshot.codes && snapshot.codes.nodes ? snapshot.codes.nodes : [];
  if (!codes.some(function(item) { return clean_(item && item.code) === clean_(coupon.code); })) {
    return { ok: false, reason: 'code_mismatch' };
  }

  if (Number(snapshot.usageLimit) !== JILL_REWARD_USAGE_LIMIT || snapshot.appliesOncePerCustomer !== JILL_REWARD_APPLIES_ONCE_PER_CUSTOMER) {
    return { ok: false, reason: 'usage_policy' };
  }

  const combines = snapshot.combinesWith || {};
  if (combines.orderDiscounts !== JILL_REWARD_ORDER_STACKING || combines.productDiscounts !== JILL_REWARD_PRODUCT_STACKING || combines.shippingDiscounts !== JILL_REWARD_SHIPPING_STACKING) {
    return { ok: false, reason: 'stacking_policy' };
  }

  const context = snapshot.context || {};
  const customers = context.customers || [];
  if (
    context.__typename !== 'DiscountCustomers' ||
    !customers.some(function(item) { return item && item.id === customerId; })
  ) {
    return { ok: false, reason: 'customer_targeting' };
  }

  const gets = snapshot.customerGets || {};
  const value = gets.value || {};
  const amount = value.amount || {};
  const items = gets.items || {};
  if (
    value.__typename !== 'DiscountAmount' ||
    amount.currencyCode !== 'USD' ||
    Number(amount.amount) !== Number(tier.value) ||
    value.appliesOnEachItem !== false ||
    items.__typename !== 'AllDiscountItems' ||
    items.allItems !== true
  ) {
    return { ok: false, reason: 'discount_value' };
  }

  const minimum = snapshot.minimumRequirement || {};
  const subtotal = minimum.greaterThanOrEqualToSubtotal || {};
  if (
    minimum.__typename !== 'DiscountMinimumSubtotal' ||
    subtotal.currencyCode !== 'USD' ||
    Number(subtotal.amount) !== Number(tier.minimum)
  ) {
    return { ok: false, reason: 'minimum_order' };
  }

  if (!expirationAligned) {
    return { ok: false, reason: 'expiration_policy' };
  }

  return { ok: true };
}

function deleteRewardDiscountIfPresent_(discountId) {
  const targetId = clean_(discountId);
  if (!targetId) return null;
  const snapshots = rewardDiscountSnapshots_([targetId]);
  if (!snapshots[targetId]) return null;
  return deleteRewardDiscount_(targetId);
}

function markRewardCouponsUsedInWallet_(wallet, order, now) {
  const codes = orderDiscountCodes_(order);
  if (!codes.length) return false;

  const usedAt = (now || new Date()).toISOString();
  let changed = false;

  (wallet || []).forEach(function(coupon) {
    if (!rewardCouponIsActive_(coupon, now || new Date())) return;
    const code = clean_(coupon.code);
    if (!code || codes.indexOf(code) === -1) return;

    coupon.status = 'used';
    coupon.used_at = coupon.used_at || usedAt;
    coupon.order_id = order.id;
    changed = true;
  });

  return changed;
}

function revokeActiveRewardsForSolvency_(wallet, earnedPoints, now) {
  const currentTime = now || new Date();
  let committed = rewardCommittedPoints_(wallet, currentTime);
  const earned = Math.max(0, Number(earnedPoints) || 0);
  let revokedPoints = 0;

  if (committed <= earned) {
    return { revoked_points: 0, committed_points: committed };
  }

  const candidates = (wallet || [])
    .filter(function(coupon) { return rewardCouponIsActive_(coupon, currentTime); })
    .sort(function(a, b) {
      return Date.parse(b.created_at || '') - Date.parse(a.created_at || '');
    });

  for (let i = 0; i < candidates.length && committed > earned; i++) {
    const coupon = candidates[i];
    const points = Math.max(0, Number(coupon.points) || 0);

    if (coupon.discount_id) {
      deleteRewardDiscountIfPresent_(coupon.discount_id);
    }

    coupon.status = 'revoked';
    coupon.revoked_at = currentTime.toISOString();
    coupon.revoked_reason = 'refund_solvency';
    revokedPoints += points;
    committed = Math.max(0, committed - points);
  }

  return {
    revoked_points: revokedPoints,
    committed_points: committed
  };
}

function rewardDeletedDiscountQueue_() {
  const raw = clean_(
    PropertiesService.getScriptProperties().getProperty(
      JILL_REWARDS_DELETED_DISCOUNT_QUEUE_PROPERTY
    )
  );

  if (!raw) return [];

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error('Invalid JILL Rewards deleted-discount queue JSON.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Invalid JILL Rewards deleted-discount queue shape.');
  }

  return parsed
    .filter(function(job) {
      return job && clean_(job.discount_id);
    })
    .map(function(job) {
      return {
        discount_id: clean_(job.discount_id),
        cursor: clean_(job.cursor) || null,
        enqueued_at: clean_(job.enqueued_at) || null
      };
    });
}

function saveRewardDeletedDiscountQueue_(queue) {
  const props = PropertiesService.getScriptProperties();
  const normalized = Array.isArray(queue) ? queue : [];

  if (!normalized.length) {
    props.deleteProperty(JILL_REWARDS_DELETED_DISCOUNT_QUEUE_PROPERTY);
    return;
  }

  props.setProperty(
    JILL_REWARDS_DELETED_DISCOUNT_QUEUE_PROPERTY,
    JSON.stringify(normalized)
  );
}

function enqueueDeletedRewardDiscount_(discountId) {
  const targetId = clean_(discountId);
  if (!targetId) {
    throw new Error('Deleted reward discount queue requires a discount ID.');
  }

  const queue = rewardDeletedDiscountQueue_();
  const existing = queue.some(function(job) {
    return clean_(job && job.discount_id) === targetId;
  });

  if (!existing) {
    queue.push({
      discount_id: targetId,
      cursor: null,
      enqueued_at: new Date().toISOString()
    });
    saveRewardDeletedDiscountQueue_(queue);
  }

  return {
    queued: !existing,
    already_queued: existing,
    queue_depth: queue.length
  };
}

function processDeletedRewardDiscountQueue_() {
  const queue = rewardDeletedDiscountQueue_();

  if (!queue.length) {
    return {
      ok: true,
      queue_depth: 0,
      processed_discount_id: null,
      pages_scanned: 0,
      customers_scanned: 0,
      reconciled_customers: 0,
      restored_points: 0,
      cycle_complete: false
    };
  }

  const job = queue[0];
  const targetId = clean_(job.discount_id);
  const stillExists = rewardDiscountSnapshots_([targetId]);

  if (stillExists[targetId]) {
    queue.shift();
    saveRewardDeletedDiscountQueue_(queue);

    return {
      ok: true,
      queue_depth: queue.length,
      processed_discount_id: targetId,
      pages_scanned: 0,
      customers_scanned: 0,
      reconciled_customers: 0,
      restored_points: 0,
      cycle_complete: true,
      skipped: 'Discount still exists in Shopify'
    };
  }

  let after = clean_(job.cursor) || null;
  let pagesScanned = 0;
  let customersScanned = 0;
  let reconciledCustomers = 0;
  let restoredPoints = 0;
  let cycleComplete = false;
  let cursorRecovered = false;

  const query = `
    query JillDeletedRewardDiscount($first: Int!, $after: String) {
      customers(first: $first, after: $after) {
        nodes {
          id
          pointsBalance: metafield(
            namespace: "jill_rewards",
            key: "points_balance"
          ) { value compareDigest }
          pointsEarned: metafield(
            namespace: "jill_rewards",
            key: "points_earned_lifetime"
          ) { value compareDigest }
          manualAdjustments: metafield(
            namespace: "jill_rewards",
            key: "manual_adjustments"
          ) { value compareDigest }
          pointsRedeemed: metafield(
            namespace: "jill_rewards",
            key: "points_redeemed_lifetime"
          ) { value compareDigest }
          coupons: metafield(
            namespace: "jill_rewards",
            key: "coupons"
          ) { value compareDigest }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  while (pagesScanned < JILL_REWARDS_DELETED_DISCOUNT_MAX_PAGES_PER_RUN) {
    let data;

    try {
      data = shopifyGraphQL_(query, {
        first: JILL_REWARDS_DELETED_DISCOUNT_PAGE_SIZE,
        after: after
      });
    } catch (pageErr) {
      if (after && pagesScanned === 0 && !cursorRecovered) {
        console.error(
          'JILL Rewards deleted-discount cursor reset after Shopify rejected cursor: ' +
          (pageErr && pageErr.stack ? pageErr.stack : pageErr)
        );
        job.cursor = null;
        queue[0] = job;
        saveRewardDeletedDiscountQueue_(queue);
        after = null;
        cursorRecovered = true;
        continue;
      }
      throw pageErr;
    }

    const connection = data.customers || {};
    const customers = connection.nodes || [];

    customers.forEach(function(customer) {
      customersScanned += 1;
      if (!customer || !customer.id || !customer.coupons) return;

      try {
        const now = new Date();
        const original = rewardWallet_(customer.coupons);
        const wallet = normalizeRewardCoupons_(original, now);
        let changed = JSON.stringify(original) !== JSON.stringify(wallet);
        let released = 0;

        wallet.forEach(function(coupon) {
          if (
            clean_(coupon && coupon.discount_id) === targetId &&
            rewardCouponIsActive_(coupon, now)
          ) {
            released += Math.max(0, Number(coupon.points) || 0);
            coupon.status = 'revoked';
            coupon.revoked_at = now.toISOString();
            coupon.revoked_reason = 'admin_deleted';
            changed = true;
          }
        });

        if (!changed || released <= 0) return;

        const committed = rewardCommittedPoints_(wallet, now);
        const earned = rewardAdjustedEarned_(customer);
        const balance = Math.max(0, earned - committed);

        setRewardMetafields_([
          rewardMetafieldInput_(
            customer.id,
            'coupons',
            'json',
            JSON.stringify(wallet),
            customer.coupons
          ),
          rewardMetafieldInput_(
            customer.id,
            'points_balance',
            'number_integer',
            balance,
            customer.pointsBalance
          ),
          rewardMetafieldInput_(
            customer.id,
            'points_redeemed_lifetime',
            'number_integer',
            committed,
            customer.pointsRedeemed
          )
        ]);

        reconciledCustomers += 1;
        restoredPoints += released;
      } catch (customerErr) {
        console.error(
          'JILL Rewards deleted-discount customer ' + customer.id + ': ' +
          (customerErr && customerErr.stack ? customerErr.stack : customerErr)
        );
      }
    });

    pagesScanned += 1;

    const pageInfo = connection.pageInfo || {};
    const hasNextPage = Boolean(pageInfo.hasNextPage);
    const nextCursor = clean_(pageInfo.endCursor) || null;

    if (!hasNextPage) {
      queue.shift();
      saveRewardDeletedDiscountQueue_(queue);
      after = null;
      cycleComplete = true;
      break;
    }

    if (!nextCursor || nextCursor === after) {
      throw new Error(
        'JILL Rewards deleted-discount pagination returned an invalid next cursor.'
      );
    }

    // Commit queue progress only after the page has been handled. If Apps
    // Script stops earlier, the same page is revisited and wallet writes
    // converge safely through coupon status + compareDigest semantics.
    job.cursor = nextCursor;
    queue[0] = job;
    saveRewardDeletedDiscountQueue_(queue);
    after = nextCursor;
  }

  const currentQueue = rewardDeletedDiscountQueue_();
  const result = {
    ok: true,
    queue_depth: currentQueue.length,
    processed_discount_id: targetId,
    pages_scanned: pagesScanned,
    customers_scanned: customersScanned,
    reconciled_customers: reconciledCustomers,
    restored_points: restoredPoints,
    cursor_recovered: cursorRecovered,
    cycle_complete: cycleComplete
  };

  Logger.log(
    'JILL Rewards deleted discount queue ' +
    targetId + ': ' + JSON.stringify(result)
  );

  return result;
}

function normalizeRewardWalletForCustomer_(customer) {
  if (!customer || !customer.id) return false;

  const now = new Date();
  const original = rewardWallet_(customer.coupons);
  const wallet = normalizeRewardCoupons_(original, now);
  let changed = JSON.stringify(original) !== JSON.stringify(wallet);

  const active = wallet.filter(function(coupon) {
    return rewardCouponIsActive_(coupon, now);
  });
  const ids = active
    .map(function(coupon) { return clean_(coupon.discount_id); })
    .filter(Boolean);
  const snapshots = rewardDiscountSnapshots_(ids);

  active.forEach(function(coupon) {
    const discountId = clean_(coupon.discount_id);
    const integrity = rewardDiscountIntegrity_(
      discountId ? snapshots[discountId] : null,
      coupon,
      customer.id,
      now
    );

    if (integrity.used) {
      coupon.status = 'used';
      coupon.used_at = coupon.used_at || now.toISOString();
      coupon.usage_verified_at = now.toISOString();
      changed = true;
      return;
    }

    if (integrity.expired) {
      coupon.status = 'expired';
      coupon.expired_at = coupon.expired_at || now.toISOString();
      changed = true;
      return;
    }

    if (integrity.ok) return;

    if (discountId && snapshots[discountId]) {
      deleteRewardDiscountIfPresent_(discountId);
    }

    coupon.status = 'revoked';
    coupon.revoked_at = now.toISOString();
    coupon.revoked_reason = 'integrity_' + integrity.reason;
    changed = true;
  });

  const committed = rewardCommittedPoints_(wallet, now);
  const earned = rewardAdjustedEarned_(customer);
  const balance = Math.max(0, earned - committed);
  const metafields = [];

  if (changed) {
    metafields.push(
      rewardMetafieldInput_(
        customer.id,
        'coupons',
        'json',
        JSON.stringify(wallet),
        customer.coupons
      )
    );
  }

  if (rewardInt_(customer.pointsRedeemed) !== committed) {
    metafields.push(
      rewardMetafieldInput_(
        customer.id,
        'points_redeemed_lifetime',
        'number_integer',
        committed,
        customer.pointsRedeemed
      )
    );
  }

  if (rewardInt_(customer.pointsBalance) !== balance) {
    metafields.push(
      rewardMetafieldInput_(
        customer.id,
        'points_balance',
        'number_integer',
        balance,
        customer.pointsBalance
      )
    );
  }

  if (!metafields.length) return false;

  setRewardMetafields_(metafields);
  return true;
}

function orderDiscountCodes_(order) {
  const applications =
    order && order.discountApplications && order.discountApplications.nodes
      ? order.discountApplications.nodes
      : [];

  return applications
    .map(function(application) {
      return clean_(application && application.code);
    })
    .filter(Boolean);
}

function setRewardMetafields_(metafields) {
  const mutation = `
    mutation SetJillRewardMetafields($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields {
          id
          namespace
          key
          value
          compareDigest
        }
        userErrors { field message code }
      }
    }
  `;

  const data = shopifyGraphQL_(mutation, { metafields: metafields });
  const payload = data.metafieldsSet || {};
  const errors = payload.userErrors || [];

  if (errors.length) {
    throw new Error(
      'Shopify metafieldsSet: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }

  return payload.metafields || [];
}

function rewardMetafieldInput_(ownerId, key, type, value, existing) {
  const input = {
    ownerId: ownerId,
    namespace: 'jill_rewards',
    key: key,
    type: type,
    value: String(value)
  };

  input.compareDigest = existing ? existing.compareDigest : null;
  return input;
}

// Manual adjustments are wallet inputs, separate from purchase earnings and
// coupon commitments. Keep reading them when the write gate is off.
function rewardManualEntries_(customer) {
  const field=customer && customer.manualAdjustments;
  if(!field)return [];
  const entries=JSON.parse(field.value);
  if(!Array.isArray(entries)||entries.length>1000)
    throw new Error('Invalid Rewards adjustment history');
  const seen=new Set();
  for(const entry of entries){
    if(!entry||!/^jill:work:reward:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(entry.operation_id)||
       seen.has(entry.operation_id)||!Number.isSafeInteger(entry.delta)||!entry.delta||
       Math.abs(entry.delta)>2147483647)
      throw new Error('Invalid Rewards adjustment entry');
    seen.add(entry.operation_id);
  }
  return entries;
}

function rewardAdjustedEarned_(customer,purchaseEarned) {
  const earned=purchaseEarned===undefined?rewardInt_(customer.pointsEarned):purchaseEarned;
  const total=rewardManualEntries_(customer).reduce(function(value,entry){
    return value+entry.delta;
  },earned);
  if(!Number.isSafeInteger(total))throw new Error('Invalid adjusted Rewards total');
  return total;
}

// Authenticated transport into the existing wallet owner. A dedicated key and
// the WORK runtime flag are required independently of the merchant journal.
function jillWorkRewardAdjustmentRequest_(e) {
  const props=PropertiesService.getScriptProperties();
  const shop='jill-work.myshopify.com';
  const secret=String(props.getProperty('JILL_WORK_REWARD_ADJUSTMENT_SECRET')||'');
  const denied=function(){return json_({ok:false,code:'forbidden'});};
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX||
     normalizeShopDomain_(clean_(props.getProperty('SHOPIFY_SHOP')))!==shop||
     props.getProperty('JILL_WORK_REWARD_ADJUSTMENTS_ENABLED')!=='true'||secret.length<32||
     !e||!e.postData||e.postData.length>2048)return denied();
  const p=e.parameter||{};
  const fields=['member_id','operation_id','revision','delta','actor_staff_id','reverses','timestamp','nonce'];
  const keys=['jill_rewards_adjustment_apply','shop','signature'].concat(fields);
  if(Object.keys(p).length!==keys.length||keys.some(function(key){
    return !e.parameters||!Array.isArray(e.parameters[key])||e.parameters[key].length!==1;
  })||p.shop!==shop||p.jill_rewards_adjustment_apply!=='1'||
     !/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/.test(p.member_id)||
     !/^jill:work:reward:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(p.operation_id)||
     !/^[1-9][0-9]{0,9}$/.test(p.revision)||! /^-?[1-9][0-9]{0,9}$/.test(p.delta)||
     !/^[1-9][0-9]{0,19}$/.test(p.actor_staff_id)||
     (p.reverses!==''&&!/^jill:work:reward:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(p.reverses))||
     !/^[0-9]{13}$/.test(p.timestamp)||Math.abs(Date.now()-Number(p.timestamp))>60000||
     !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(p.nonce)||
     !/^[a-f0-9]{64}$/.test(p.signature))return denied();
  const values=fields.map(function(key){return p[key];});
  const sign=function(parts){
    return Utilities.computeHmacSha256Signature(parts.join('\n'),secret)
      .map(function(byte){return ('0'+((byte+256)%256).toString(16)).slice(-2);}).join('');
  };
  if(!constantTimeEqual_(p.signature,sign(['jill_rewards_adjustment_apply_v1',shop].concat(values))))
    return denied();
  let result;
  try{
    result=applyWorkRewardAdjustment_({member_id:p.member_id,operation_id:p.operation_id,
      revision:Number(p.revision),delta:Number(p.delta),actor_staff_id:p.actor_staff_id,
      reverses:p.reverses||null});
  }catch(error){result={ok:false,code:'unconfirmed'};}
  const response={code:result.code};
  if(result.ok){
    response.balance_after=result.receipt.balance_after;
    response.applied_at=result.receipt.applied_at;
  }
  response.signature=sign(['jill_rewards_adjustment_result_v1',shop].concat(values,[
    response.code,result.ok?String(response.balance_after):'',result.ok?response.applied_at:'',
  ]));
  return json_(response);
}

// Internal wallet command. Call only with a verified HQ journal receipt.
function applyWorkRewardAdjustment_(receipt) {
  const props=PropertiesService.getScriptProperties();
  if(JILL_REWARDS_RUNTIME!=='WORK'||JILL_CUSTOM_ORDER_SANDBOX||
     props.getProperty('JILL_WORK_REWARD_ADJUSTMENTS_ENABLED')!=='true')
    return {ok:false,code:'not_enabled'};
  if(!receipt||!/^gid:\/\/shopify\/Customer\/[1-9][0-9]{0,19}$/.test(receipt.member_id)||
     !/^jill:work:reward:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(receipt.operation_id)||
     !/^[1-9][0-9]{0,19}$/.test(receipt.actor_staff_id)||
     !Number.isSafeInteger(receipt.revision)||receipt.revision<1||
     !Number.isSafeInteger(receipt.delta)||!receipt.delta||Math.abs(receipt.delta)>2147483647)
    return {ok:false,code:'invalid_adjustment'};
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try{
    const customer=getRewardsCustomer_(receipt.member_id);
    if(!customer||customer.id!==receipt.member_id)return {ok:false,code:'member_unverified'};
    const entries=rewardManualEntries_(customer);
    const reverses=receipt.reverses||null;
    const existing=entries.find(function(entry){return entry.operation_id===receipt.operation_id;});
    if(existing){
      if(existing.revision!==receipt.revision||existing.delta!==receipt.delta||
         existing.actor_staff_id!==receipt.actor_staff_id||existing.reverses!==reverses)
        return {ok:false,code:'operation_conflict'};
      return {ok:true,code:'already_applied',receipt:existing,balance:rewardInt_(customer.pointsBalance)};
    }
    if(entries.length>=1000)return {ok:false,code:'history_capacity'};
    if(receipt.revision!==entries.length+1)return {ok:false,code:'revision_conflict'};
    if(reverses){
      const original=entries.find(function(entry){return entry.operation_id===reverses;});
      if(!original||original.reverses||receipt.delta!==-original.delta||
        entries.some(function(entry){return entry.reverses===reverses;}))
        return {ok:false,code:'invalid_reversal'};
    }
    const now=new Date();
    const committed=rewardCommittedPoints_(rewardWallet_(customer.coupons),now);
    const adjusted=rewardAdjustedEarned_(customer)+receipt.delta;
    if(!Number.isSafeInteger(adjusted))return {ok:false,code:'invalid_adjustment'};
    if(receipt.delta<0&&adjusted<committed)return {ok:false,code:'insufficient_points'};
    const balance=Math.max(0,adjusted-committed);
    const entry={operation_id:receipt.operation_id,revision:receipt.revision,delta:receipt.delta,
      actor_staff_id:receipt.actor_staff_id,reverses,balance_after:balance,applied_at:now.toISOString()};
    setRewardMetafields_([
      rewardMetafieldInput_(customer.id,'manual_adjustments','json',
        JSON.stringify(entries.concat([entry])),customer.manualAdjustments),
      rewardMetafieldInput_(customer.id,'points_balance','number_integer',balance,customer.pointsBalance),
    ]);
    return {ok:true,code:'applied',receipt:entry,balance};
  }finally{
    lock.releaseLock();
  }
}

function rewardInt_(metafield) {
  const value =
    metafield && metafield.value != null
      ? Number.parseInt(metafield.value, 10)
      : 0;

  return Number.isFinite(value) ? value : 0;
}

function rewardCode_(value) {
  const token = Utilities
    .getUuid()
    .replace(/-/g, '')
    .slice(0, 8)
    .toUpperCase();

  return 'JILL' + value + '-' + token;
}



/* ---------------------------
   CUSTOM ORDER DELIVERY STATE
---------------------------- */

function submissionState_(status) {
  const raw = clean_(status);
  const state = {
    shopify: 'PENDING',
    customerEmail: 'PENDING',
    merchantEmail: 'PENDING'
  };

  // Preserve the meaning of historical rows while migrating them to the
  // canonical stage status the next time that submission is retried.
  if (raw === 'SENT + SHOPIFY') {
    state.shopify = 'SYNCED';
    state.customerEmail = 'ACCEPTED';
    return state;
  }

  if (raw === 'SENT / SHOPIFY ERROR') {
    state.shopify = 'ERROR';
    state.customerEmail = 'ACCEPTED';
    return state;
  }

  if (raw === 'SENT') {
    state.customerEmail = 'ACCEPTED';
    return state;
  }

  const shopifyMatch = raw.match(/(?:^|\|\s*)SHOPIFY=(PENDING|ATTEMPTING|SYNCED|ERROR)(?:\s*\||$)/);
  const customerMatch = raw.match(/(?:^|\|\s*)CUSTOMER_EMAIL=(PENDING|ATTEMPTING|ACCEPTED|ERROR)(?:\s*\||$)/);
  const merchantMatch = raw.match(/(?:^|\|\s*)MERCHANT_EMAIL=(PENDING|ATTEMPTING|ACCEPTED|ERROR)(?:\s*\||$)/);

  if (shopifyMatch) state.shopify = shopifyMatch[1];
  if (customerMatch) state.customerEmail = customerMatch[1];
  if (merchantMatch) state.merchantEmail = merchantMatch[1];

  return state;
}

function submissionStatusValue_(state) {
  return [
    'RECEIVED',
    'SHOPIFY=' + state.shopify,
    'CUSTOMER_EMAIL=' + state.customerEmail,
    'MERCHANT_EMAIL=' + state.merchantEmail
  ].join(' | ');
}

function writeSubmissionStatus_(sheet, row, statusColumn, state) {
  sheet
    .getRange(row, statusColumn)
    .setValue(submissionStatusValue_(state));
  SpreadsheetApp.flush();
}

function submissionComplete_(state) {
  return (
    state.shopify === 'SYNCED' &&
    state.customerEmail === 'ACCEPTED' &&
    state.merchantEmail === 'ACCEPTED'
  );
}

function emailStageShouldAttempt_(stage) {
  // Only a never-attempted email may be sent automatically. ERROR and
  // ATTEMPTING are terminal for network retries so an ambiguous MailApp
  // outcome cannot create a duplicate customer or merchant message.
  return stage === 'PENDING';
}

function logSubmissionStageError_(submissionId, stage, err) {
  console.error(
    'Custom Order ' + submissionId + ' — ' + stage + ' failed: ' +
    (err && err.stack ? err.stack : err)
  );
}

function customOrderSuccess_(submissionId, duplicate) {
  return json_({
    version: 1,
    operation: 'custom_order.submit.result',
    ok: true,
    submission_id: submissionId,
    duplicate: Boolean(duplicate),
    status: 'received'
  });
}

function customOrderFailure_(code, message, retryable) {
  return json_({
    version: 1,
    operation: 'custom_order.submit.result',
    ok: false,
    error: {
      code: clean_(code) || 'backend_error',
      message: clean_(message) || 'Custom Order request failed.',
      retryable: Boolean(retryable)
    }
  });
}


/* ---------------------------
   CUSTOMER CONFIRMATION
---------------------------- */

function sendCustomerConfirmation_(data) {
  assertMailQuota_('customer confirmation');

  const nameText = clean_(data.name) || 'there';
  const dateNeededText = clean_(data.date_needed) || 'Not provided';
  const fulfillmentText = clean_(data.fulfillment) || 'Not provided';
  const name = escapeHtml_(nameText);
  const dateNeeded = escapeHtml_(dateNeededText);
  const fulfillment = escapeHtml_(fulfillmentText);
  const subject = 'We received your JILL custom order request 💜';

  const html = `
    <p>Hi ${name},</p>

    <p>
      JILL received your custom order request and it is now under review.
    </p>

    <p>
      This confirmation only means we received your request. It is
      <strong>not</strong> a confirmed order, <strong>not</strong> a confirmed
      price, <strong>not</strong> a confirmed production slot, and
      <strong>not</strong> a guaranteed delivery date.
    </p>

    <p>
      <strong>Date Needed:</strong> ${dateNeeded}<br>
      <strong>Fulfillment:</strong> ${fulfillment}
    </p>

    <p>
      We will review the details you submitted and contact you with next steps.
      If we need clarification, we will use your preferred contact method.
    </p>

    <p>Thank you for choosing JILL!</p>

    <p>
      <strong>JILL</strong><br>
      <a href="${JILL.STORE_URL}">jillonlinestore.com</a>
    </p>
  `;

  const plainText =
`Hi ${nameText},

JILL received your custom order request and it is now under review.

This confirmation only means we received your request. It is not a confirmed order, not a confirmed price, not a confirmed production slot, and not a guaranteed delivery date.

Date Needed: ${dateNeededText}
Fulfillment: ${fulfillmentText}

We will review the details you submitted and contact you with next steps. If we need clarification, we will use your preferred contact method.

Thank you for choosing JILL!

JILL
jillonlinestore.com`;

  MailApp.sendEmail(
    data.email,
    subject,
    plainText,
    {
      htmlBody: html,
      name: 'JILL',
      replyTo: JILL.STORE_EMAIL
    }
  );
}


/* ---------------------------
   MERCHANT NOTIFICATION
---------------------------- */

function sendMerchantNotification_(data) {
  assertMailQuota_('merchant notification');

  const summary = merchantRequestSummary_(data);
  const customerName = clean_(data.name) || 'Customer';
  const subject = 'New JILL Custom Order Request — ' + customerName;
  const shipping = merchantShippingSummary_(data);

  const plainText = [
    'New JILL Custom Order Request',
    '',
    'Submission ID: ' + clean_(data.submission_id),
    'Submitted: ' + (clean_(data.submitted_at) || 'Not provided'),
    '',
    'CUSTOMER',
    'Name: ' + customerName,
    'Email: ' + clean_(data.email),
    'Phone: ' + (clean_(data.phone) || 'Not provided'),
    'Preferred contact: ' + (clean_(data.preferred_contact) || 'Not provided'),
    '',
    'REQUEST',
    'Collections selected: ' + (clean_(data.collections) || 'Not provided'),
    'Requested products/items and quantities:',
    summary.items,
    '',
    'Product Options:',
    summary.productOptions,
    '',
    'Personalization:',
    summary.personalization,
    '',
    'Theme / style: ' + (clean_(data.theme) || 'Not provided'),
    'Colors: ' + (clean_(data.colors) || 'Not provided'),
    'Reference images: ' + summary.references,
    '',
    'PLANNING',
    'Date Needed: ' + (clean_(data.date_needed) || 'Not provided'),
    'Fulfillment: ' + (clean_(data.fulfillment) || 'Not provided'),
    'Shipping: ' + shipping,
    '',
    'Marketing consent: ' + (marketingConsentGranted_(data.marketing_consent) ? 'Yes' : 'No'),
    '',
    'JILL Custom Order backend'
  ].join('\n');

  const html = `
    <h2>New JILL Custom Order Request</h2>

    <p>
      <strong>Submission ID:</strong> ${escapeHtml_(clean_(data.submission_id))}<br>
      <strong>Submitted:</strong> ${escapeHtml_(clean_(data.submitted_at) || 'Not provided')}
    </p>

    <h3>Customer</h3>
    <p>
      <strong>Name:</strong> ${escapeHtml_(customerName)}<br>
      <strong>Email:</strong> ${escapeHtml_(clean_(data.email))}<br>
      <strong>Phone:</strong> ${escapeHtml_(clean_(data.phone) || 'Not provided')}<br>
      <strong>Preferred contact:</strong> ${escapeHtml_(clean_(data.preferred_contact) || 'Not provided')}
    </p>

    <h3>Request</h3>
    <p>
      <strong>Collections selected:</strong> ${escapeHtml_(clean_(data.collections) || 'Not provided')}
    </p>

    <p><strong>Requested products/items and quantities:</strong><br>${multilineHtml_(summary.items)}</p>
    <p><strong>Product Options:</strong><br>${multilineHtml_(summary.productOptions)}</p>
    <p><strong>Personalization:</strong><br>${multilineHtml_(summary.personalization)}</p>

    <p>
      <strong>Theme / style:</strong> ${escapeHtml_(clean_(data.theme) || 'Not provided')}<br>
      <strong>Colors:</strong> ${escapeHtml_(clean_(data.colors) || 'Not provided')}<br>
      <strong>Reference images:</strong> ${multilineHtml_(summary.references)}
    </p>

    <h3>Planning</h3>
    <p>
      <strong>Date Needed:</strong> ${escapeHtml_(clean_(data.date_needed) || 'Not provided')}<br>
      <strong>Fulfillment:</strong> ${escapeHtml_(clean_(data.fulfillment) || 'Not provided')}<br>
      <strong>Shipping:</strong> ${escapeHtml_(shipping)}
    </p>

    <p>
      <strong>Marketing consent:</strong>
      ${marketingConsentGranted_(data.marketing_consent) ? 'Yes' : 'No'}
    </p>

    <p><a href="${JILL.STORE_URL}">jillonlinestore.com</a></p>
  `;

  MailApp.sendEmail(
    JILL.STORE_EMAIL,
    subject,
    plainText,
    {
      htmlBody: html,
      name: 'JILL Custom Orders',
      replyTo: data.email
    }
  );
}

function assertMailQuota_(label) {
  const remaining = MailApp.getRemainingDailyQuota();

  if (remaining < 1) {
    throw new Error(
      'Google mail quota exhausted before ' + label +
      '. Remaining recipient quota: ' + remaining
    );
  }
}

function canonicalCustomOrderRequest_(data) {
  const raw = clean_(data.raw_payload);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    return null;
  }
}

function merchantRequestSummary_(data) {
  const request = canonicalCustomOrderRequest_(data);
  const items = request && Array.isArray(request.items) ? request.items : [];
  const flatProducts = clean_(data.products);
  const itemLines = [];
  const optionBlocks = [];
  const personalizationBlocks = [];
  const referenceIds = [];

  if (flatProducts) {
    itemLines.push(flatProducts);
  } else {
    items.forEach(function(item) {
      const title = clean_(item && item.title) || clean_(item && item.product_id) || 'Item';
      const quantity = Math.max(1, Number(item && item.quantity) || 1);
      itemLines.push(title + ' — Qty ' + quantity);
    });
  }

  items.forEach(function(item) {
    const title = clean_(item && item.title) || clean_(item && item.product_id) || 'Item';
    const optionLines = [];
    const attributes = item && Array.isArray(item.attributes) ? item.attributes : [];
    const variants = item && Array.isArray(item.variant_allocations)
      ? item.variant_allocations
      : [];

    attributes.forEach(function(attribute) {
      optionLines.push(formatMerchantAttribute_(attribute));
    });

    variants.forEach(function(variant) {
      const variantTitle = clean_(variant && variant.title) || clean_(variant && variant.variant_id) || 'Variant';
      const quantity = Math.max(1, Number(variant && variant.quantity) || 1);
      optionLines.push('Variant: ' + variantTitle + ' — Qty ' + quantity);
    });

    if (optionLines.length) {
      optionBlocks.push(title + '\n  ' + optionLines.join('\n  '));
    }

    const groups = item && Array.isArray(item.personalization_groups)
      ? item.personalization_groups
      : [];

    groups.forEach(function(group, index) {
      const groupLines = [];
      const groupAttributes = group && Array.isArray(group.attributes)
        ? group.attributes
        : [];
      const allocations = group && Array.isArray(group.allocations)
        ? group.allocations
        : [];

      groupAttributes.forEach(function(attribute) {
        groupLines.push(formatMerchantAttribute_(attribute));
      });

      groupLines.push('Allocated units: ' + allocations.length);
      personalizationBlocks.push(
        title + ' — Personalization ' + (index + 1) + '\n  ' +
        groupLines.join('\n  ')
      );
    });

    const itemReferenceIds = item && Array.isArray(item.reference_ids)
      ? item.reference_ids
      : [];
    itemReferenceIds.forEach(function(referenceId) {
      const value = clean_(referenceId);
      if (value && referenceIds.indexOf(value) === -1) referenceIds.push(value);
    });
  });

  if (request && Array.isArray(request.reference_ids)) {
    request.reference_ids.forEach(function(referenceId) {
      const value = clean_(referenceId);
      if (value && referenceIds.indexOf(value) === -1) referenceIds.push(value);
    });
  }

  const referenceText = clean_(data.reference_images);
  const referenceParts = [];
  if (referenceText) referenceParts.push(referenceText);
  if (referenceIds.length) {
    referenceParts.push(
      referenceIds.length + ' reference file(s):\n' + referenceIds.join('\n')
    );
  }

  return {
    items: itemLines.length ? itemLines.join('\n') : 'Not provided',
    productOptions: optionBlocks.length ? optionBlocks.join('\n\n') : 'No additional product options provided',
    personalization: personalizationBlocks.length ? personalizationBlocks.join('\n\n') : 'No personalization provided',
    references: referenceParts.length ? referenceParts.join('\n') : 'No reference images provided'
  };
}

function formatMerchantAttribute_(attribute) {
  const label =
    clean_(attribute && attribute.label) ||
    clean_(attribute && attribute.id) ||
    'Option';
  const value = attribute ? attribute.value : '';
  let formatted = '';

  if (Array.isArray(value)) {
    formatted = value.map(function(item) { return clean_(item); }).filter(Boolean).join(', ');
  } else if (typeof value === 'boolean') {
    formatted = value ? 'Yes' : 'No';
  } else {
    formatted = clean_(value);
  }

  return label + ': ' + (formatted || 'Not provided');
}

function merchantShippingSummary_(data) {
  const fulfillment = clean_(data.fulfillment).toLowerCase();
  const address = [clean_(data.city), clean_(data.state), clean_(data.zip)]
    .filter(Boolean)
    .join(', ');

  if (fulfillment.indexOf('shipping') === -1) {
    return address || 'Not applicable';
  }

  return address || 'Shipping selected; address not provided';
}

function multilineHtml_(value) {
  return escapeHtml_(clean_(value) || 'Not provided').replace(/\n/g, '<br>');
}


/* ---------------------------
   SHOPIFY CUSTOMER SYNC
---------------------------- */

function syncShopifyCustomer_(data) {
  const email = clean_(data.email).toLowerCase();

  if (!isValidEmail_(email)) {
    throw new Error('Cannot sync Shopify customer without a valid email.');
  }

  const submittedPhone = normalizePhone_(data.phone);
  const mutation = `
    mutation UpsertCustomer(
      $identifier: CustomerSetIdentifiers,
      $input: CustomerSetInput!
    ) {
      customerSet(identifier: $identifier, input: $input) {
        customer { id email }
        userErrors { field message }
      }
    }
  `;

  const input = {
    email: email,
    firstName: firstName_(data.name),
    lastName: lastName_(data.name)
  };

  if (!input.lastName) delete input.lastName;
  if (submittedPhone) input.phone = submittedPhone;

  let result = shopifyGraphQL_(mutation, {
    identifier: { email: email },
    input: input
  });
  let payload = result.customerSet || {};
  let errors = payload.userErrors || [];

  // A malformed or already-owned phone number must not block the email-based
  // customer upsert. Retry without phone, preserving the canonical email ID.
  if (errors.length && submittedPhone) {
    delete input.phone;
    result = shopifyGraphQL_(mutation, {
      identifier: { email: email },
      input: input
    });
    payload = result.customerSet || {};
    errors = payload.userErrors || [];
  }

  if (errors.length) {
    throw new Error(
      'Shopify customerSet: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }

  const customer = payload.customer;

  if (!customer || !customer.id) {
    throw new Error('Shopify customerSet returned no customer ID.');
  }

  setShopifyCustomerMetafields_(customer.id, data);

  // Unchecked consent never changes an existing marketing state. A checked
  // submission converges to the production-proven SINGLE_OPT_IN state using
  // the original submission timestamp so retries do not invent new consent.
  if (marketingConsentGranted_(data.marketing_consent)) {
    subscribeEmailMarketing_(
      customer.id,
      data.marketing_consent_at || data.submitted_at
    );
  }

  return customer.id;
}

function setShopifyCustomerMetafields_(customerId, data) {
  const metafields = buildCustomerMetafields_(customerId, data);

  if (!metafields.length) return;

  const mutation = `
    mutation SetCustomerMetafields(
      $metafields: [MetafieldsSetInput!]!
    ) {
      metafieldsSet(metafields: $metafields) {
        metafields {
          namespace
          key
          value
        }
        userErrors {
          field
          message
          code
        }
      }
    }
  `;

  const result = shopifyGraphQL_(mutation, {
    metafields: metafields
  });
  const payload = result.metafieldsSet || {};
  const errors = payload.userErrors || [];

  if (errors.length) {
    throw new Error(
      'Shopify metafieldsSet: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }
}

function buildCustomerMetafields_(ownerId, data) {
  const metafields = [];

  function addText(key, value) {
    value = clean_(value);
    if (!value) return;

    metafields.push({
      ownerId: ownerId,
      namespace: 'jill',
      key: key,
      type: 'single_line_text_field',
      value: value.replace(/\s+/g, ' ').trim()
    });
  }

  function addLongText(key, value) {
    value = clean_(value);
    if (!value) return;

    metafields.push({
      ownerId: ownerId,
      namespace: 'jill',
      key: key,
      type: 'multi_line_text_field',
      value: value
    });
  }

  function addDate(key, value) {
    value = clean_(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;

    metafields.push({
      ownerId: ownerId,
      namespace: 'jill',
      key: key,
      type: 'date',
      value: value
    });
  }

  function addDateTime(key, value) {
    value = clean_(value);
    if (!value) return;

    const parsed = new Date(value);
    if (isNaN(parsed.getTime())) return;

    metafields.push({
      ownerId: ownerId,
      namespace: 'jill',
      key: key,
      type: 'date_time',
      value: parsed.toISOString()
    });
  }

  addDateTime(
    'last_custom_request_at',
    data.submitted_at || new Date().toISOString()
  );
  addText('last_custom_request_id', data.submission_id);
  addText('custom_request_status', 'Received');
  addText('preferred_contact', data.preferred_contact);
  addDate('date_needed', data.date_needed);
  addText('fulfillment_preference', data.fulfillment);
  addText('city', data.city);
  addText('state', data.state);
  addText('zip', data.zip);
  addText('submitted_phone', data.phone);
  addLongText('theme_interest', data.theme);
  addLongText('color_preferences', data.colors);
  addLongText('product_interests', data.products);
  addLongText('collection_interests', data.collections);
  addText('reference_images', data.reference_images);

  if (marketingConsentGranted_(data.marketing_consent)) {
    metafields.push({
      ownerId: ownerId,
      namespace: 'jill',
      key: 'annual_reminder_enabled',
      type: 'boolean',
      value: 'true'
    });

    addText(
      'marketing_consent_source',
      data.marketing_consent_source || 'Custom Order Form'
    );

    addDateTime(
      'marketing_consent_at',
      data.marketing_consent_at || data.submitted_at || new Date().toISOString()
    );
  }

  return metafields;
}

function subscribeEmailMarketing_(customerId, consentAt) {
  const mutation = `
    mutation EmailConsent(
      $input: CustomerEmailMarketingConsentUpdateInput!
    ) {
      customerEmailMarketingConsentUpdate(input: $input) {
        customer { id }
        userErrors { field message }
      }
    }
  `;

  const timestamp = isoDateTime_(consentAt) || new Date().toISOString();
  const result = shopifyGraphQL_(mutation, {
    input: {
      customerId: customerId,
      emailMarketingConsent: {
        marketingState: 'SUBSCRIBED',
        marketingOptInLevel: 'SINGLE_OPT_IN',
        consentUpdatedAt: timestamp
      }
    }
  });
  const payload = result.customerEmailMarketingConsentUpdate || {};
  const errors = payload.userErrors || [];

  if (errors.length) {
    throw new Error(
      'Shopify email consent: ' +
      errors.map(function(error) { return error.message; }).join(' | ')
    );
  }
}

function marketingConsentGranted_(value) {
  if (value === true || value === 1) return true;
  const normalized = clean_(value).toLowerCase();
  return (
    normalized === 'yes' ||
    normalized === 'true' ||
    normalized === '1' ||
    normalized === 'on'
  );
}

function normalizePhone_(value) {
  const raw = clean_(value);
  if (!raw) return '';

  const digits = raw.replace(/\D/g, '');

  if (digits.length === 10) return '+1' + digits;
  if (digits.length === 11 && digits.charAt(0) === '1') return '+' + digits;

  if (
    raw.charAt(0) === '+' &&
    digits.length >= 8 &&
    digits.length <= 15
  ) {
    return '+' + digits;
  }

  return '';
}

/* ---------------------------
   SHOPIFY GRAPHQL
---------------------------- */

function shopifyGraphQL_(query, variables) {
  let attempt = 0;

  while (attempt < 2) {
    attempt++;

    const auth = getShopifyAuth_();
    const response = UrlFetchApp.fetch(
      'https://' + auth.shop +
      '/admin/api/' + JILL.SHOPIFY_API_VERSION + '/graphql.json',
      {
        method: 'post',
        contentType: 'application/json',
        headers: {
          'X-Shopify-Access-Token': auth.accessToken
        },
        payload: JSON.stringify({
          query: query,
          variables: variables || {}
        }),
        muteHttpExceptions: true
      }
    );

    const status = response.getResponseCode();
    const text = response.getContentText();

    if ((status === 401 || status === 403) && attempt === 1) {
      getShopifyAuth_(true);
      continue;
    }

    if (status < 200 || status >= 300) {
      throw new Error(
        'Shopify GraphQL HTTP ' + status + ': ' + text
      );
    }

    let json;
    try {
      json = JSON.parse(text);
    } catch (err) {
      throw new Error('Invalid Shopify JSON: ' + text);
    }

    if (json.errors && json.errors.length) {
      throw new Error(
        'Shopify GraphQL: ' +
        json.errors.map(function(error) {
          return error.message;
        }).join(' | ')
      );
    }

    return json.data || {};
  }

  throw new Error('Shopify authorization failed.');
}


/* ---------------------------
   SHOPIFY AUTH
---------------------------- */

function getShopifyAuth_(forceRefresh) {
  assertJillRewardsRuntimeTarget_();
  const props = PropertiesService.getScriptProperties();
  const shop = normalizeShopDomain_(
    props.getProperty('SHOPIFY_SHOP') || 'jill-online-store.myshopify.com'
  );

  let accessToken = clean_(props.getProperty('SHOPIFY_ACCESS_TOKEN'));

  if (!forceRefresh && accessToken) {
    return {
      shop: shop,
      accessToken: accessToken
    };
  }

  const clientId = clean_(props.getProperty('SHOPIFY_CLIENT_ID'));
  const clientSecret = clean_(props.getProperty('SHOPIFY_CLIENT_SECRET'));

  if (!clientId || !clientSecret) {
    throw new Error(
      'Missing SHOPIFY_CLIENT_ID or SHOPIFY_CLIENT_SECRET Script Property.'
    );
  }

  accessToken = exchangeShopifyClientCredentials_(
    shop,
    clientId,
    clientSecret
  );

  props.setProperty('SHOPIFY_ACCESS_TOKEN', accessToken);

  return {
    shop: shop,
    accessToken: accessToken
  };
}

function exchangeShopifyClientCredentials_(shop, clientId, clientSecret) {
  const response = UrlFetchApp.fetch(
    'https://' + shop + '/admin/oauth/access_token',
    {
      method: 'post',
      contentType: 'application/x-www-form-urlencoded',
      payload: {
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret
      },
      muteHttpExceptions: true
    }
  );

  const status = response.getResponseCode();
  const text = response.getContentText();

  if (status < 200 || status >= 300) {
    throw new Error(
      'Shopify token exchange HTTP ' + status + ': ' + text
    );
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new Error('Invalid Shopify token JSON: ' + text);
  }

  const accessToken = clean_(json.access_token);

  if (!accessToken) {
    throw new Error('Shopify token exchange returned no access_token.');
  }

  return accessToken;
}

function setupShopifyOAuth() {
  assertJillRewardsRuntimeTarget_();
  const props = PropertiesService.getScriptProperties();
  const shop = normalizeShopDomain_(
    props.getProperty('SHOPIFY_SHOP') || 'jill-online-store.myshopify.com'
  );
  const clientId = clean_(props.getProperty('SHOPIFY_CLIENT_ID'));

  if (!clientId) {
    throw new Error('Missing SHOPIFY_CLIENT_ID Script Property.');
  }

  const state = Utilities.getUuid();
  props.setProperty('SHOPIFY_OAUTH_STATE', state);

  const url =
    'https://' + shop + '/admin/oauth/authorize' +
    '?client_id=' + encodeURIComponent(clientId) +
    '&scope=' + encodeURIComponent(shopifyRequiredScopes_()) +
    '&redirect_uri=' + encodeURIComponent(shopifyOAuthRedirectUri_()) +
    '&state=' + encodeURIComponent(state);

  Logger.log('Open this Shopify authorization URL: ' + url);
  return url;
}

function handleShopifyOAuthCallback_(e) {
  assertJillRewardsRuntimeTarget_();
  const props = PropertiesService.getScriptProperties();
  const error = clean_(e && e.parameter ? e.parameter.error : '');

  if (error) {
    throw new Error(
      'Shopify OAuth error: ' +
      error + ' ' + clean_(e.parameter.error_description)
    );
  }

  const state = clean_(e && e.parameter ? e.parameter.state : '');
  const expectedState = clean_(props.getProperty('SHOPIFY_OAUTH_STATE'));

  if (!state || !expectedState || state !== expectedState) {
    throw new Error('Invalid Shopify OAuth state.');
  }

  const code = clean_(e.parameter.code);
  const shop = normalizeShopDomain_(e.parameter.shop);
  const clientId = clean_(props.getProperty('SHOPIFY_CLIENT_ID'));
  const clientSecret = clean_(props.getProperty('SHOPIFY_CLIENT_SECRET'));

  if (!code || !shop || !clientId || !clientSecret) {
    throw new Error('Incomplete Shopify OAuth callback.');
  }
  if (JILL_REWARDS_RUNTIME === 'WORK' && shop !== 'jill-work.myshopify.com') {
    throw new Error('WORK Shopify OAuth callback did not target JILL WORK.');
  }

  const response = UrlFetchApp.fetch(
    'https://' + shop + '/admin/oauth/access_token',
    {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: code
      }),
      muteHttpExceptions: true
    }
  );

  const status = response.getResponseCode();
  const text = response.getContentText();

  if (status < 200 || status >= 300) {
    throw new Error(
      'Shopify OAuth token exchange HTTP ' + status + ': ' + text
    );
  }

  const json = JSON.parse(text);
  const accessToken = clean_(json.access_token);

  if (!accessToken) {
    throw new Error('Shopify OAuth did not return an access token.');
  }

  props.setProperties({
    SHOPIFY_SHOP: shop,
    SHOPIFY_ACCESS_TOKEN: accessToken
  });
  props.deleteProperty('SHOPIFY_OAUTH_STATE');

  return ContentService
    .createTextOutput(
      'JILL Shopify authorization is complete. You can close this tab.'
    )
    .setMimeType(ContentService.MimeType.TEXT);
}

function shopifyRequiredScopes_() {
  return [
    'read_customers',
    'write_customers',
    'read_orders',
    'write_orders',
    'read_discounts',
    'write_discounts'
  ].join(',');
}

function shopifyOAuthRedirectUri_() {
  const props = PropertiesService.getScriptProperties();
  const configured = clean_(props.getProperty('SHOPIFY_REDIRECT_URI'));

  if (!configured) {
    throw new Error(
      'Missing SHOPIFY_REDIRECT_URI Script Property. Set it to the public Apps Script Web app /exec URL.'
    );
  }

  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^\/]+\/exec$/i.test(configured)) {
    throw new Error(
      'SHOPIFY_REDIRECT_URI must be the public Apps Script Web app URL ending in /exec, not /dev: ' + configured
    );
  }

  return configured;
}

function normalizeShopDomain_(value) {
  return clean_(value)
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/g, '')
    .toLowerCase();
}


/* ---------------------------
   SHEET STORAGE
---------------------------- */

function getSheet_() {
  const ss = SpreadsheetApp.openById(JILL.SHEET_ID);
  let sheet = ss.getSheetByName(JILL.SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(JILL.SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }

  ensureHeaders_(sheet);
  return sheet;
}

function saveSubmission_(sheet, data) {
  const row = HEADERS.map(function(header) {
    return serializeValue_(data[header]);
  });

  sheet.appendRow(row);
  return sheet.getLastRow();
}

function findSubmissionRow_(sheet, submissionId) {
  if (!submissionId || sheet.getLastRow() < 2) return 0;

  const idColumn = HEADERS.indexOf('submission_id') + 1;
  const values = sheet
    .getRange(2, idColumn, sheet.getLastRow() - 1, 1)
    .getValues();

  for (let i = 0; i < values.length; i++) {
    if (clean_(values[i][0]) === submissionId) {
      return i + 2;
    }
  }

  return 0;
}

function ensureHeaders_(sheet) {
  const current = sheet
    .getRange(1, 1, 1, HEADERS.length)
    .getValues()[0];

  let needsUpdate = false;

  for (let i = 0; i < HEADERS.length; i++) {
    if (clean_(current[i]) !== HEADERS[i]) {
      needsUpdate = true;
      break;
    }
  }

  if (needsUpdate) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
}


/* ---------------------------
   HELPERS
---------------------------- */

function parsePayload_(e) {
  if (!e || !e.postData || !e.postData.contents) {
    throw new Error('Missing request body.');
  }

  const raw = e.postData.contents;
  const type = clean_(e.postData.type).toLowerCase();

  if (type.indexOf('application/json') !== -1) {
    return JSON.parse(raw);
  }

  // application/x-www-form-urlencoded: a raw + encodes SPACE, while
  // %2B encodes a literal plus (valid in email aliases and personalization).
  // Convert raw + BEFORE percent-decoding. Converting afterward corrupts
  // jill+workqa@example.com into an invalid address containing a space.
  const data = {};
  raw.split('&').forEach(function(pair) {
    const parts = pair.split('=');
    const key = decodeURIComponent((parts.shift() || '').replace(/\+/g, ' '));
    const value = decodeURIComponent((parts.join('=') || '').replace(/\+/g, ' '));
    data[key] = value;
  });
  return data;
}

function clean_(value) {
  return value == null ? '' : String(value).trim();
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function firstName_(name) {
  const parts = clean_(name).split(/\s+/).filter(Boolean);
  return parts.length ? parts[0] : 'JILL';
}

function lastName_(name) {
  const parts = clean_(name).split(/\s+/).filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join(' ') : '';
}

function serializeValue_(value) {
  if (value == null) return '';
  if (Array.isArray(value) || typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function jsonArrayString_(value) {
  if (Array.isArray(value)) return JSON.stringify(value);

  const raw = clean_(value);
  if (!raw) return '';

  try {
    const parsed = JSON.parse(raw);
    return JSON.stringify(Array.isArray(parsed) ? parsed : [parsed]);
  } catch (err) {
    return JSON.stringify([raw]);
  }
}

function isoDate_(value) {
  const raw = clean_(value);
  if (!raw) return '';

  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? match[0] : '';
}

function isoDateTime_(value) {
  const raw = clean_(value);
  if (!raw) return '';

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function constantTimeEqual_(left, right) {
  const a = String(left || '');
  const b = String(right || '');
  const length = Math.max(a.length, b.length);
  let difference = a.length ^ b.length;

  for (let index = 0; index < length; index += 1) {
    difference |=
      (index < a.length ? a.charCodeAt(index) : 0) ^
      (index < b.length ? b.charCodeAt(index) : 0);
  }

  return difference === 0;
}

function fingerprint_(value) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
    Utilities.Charset.UTF_8
  );

  return bytes
    .map(function(byte) {
      const normalized = byte < 0 ? byte + 256 : byte;
      return ('0' + normalized.toString(16)).slice(-2);
    })
    .join('');
}

function escapeHtml_(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function json_(object) {
  return ContentService
    .createTextOutput(JSON.stringify(object))
    .setMimeType(ContentService.MimeType.JSON);
}
