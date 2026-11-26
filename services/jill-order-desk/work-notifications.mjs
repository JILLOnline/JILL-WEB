import {requireWorkMerchantIdentity} from '../../backend/jill-merchant-auth.mjs';
import {readWorkMerchantPermission} from './merchant-access.mjs';
import {projectWorkMerchantInbox} from './merchant-inbox-read.mjs';

const HEADERS={'cache-control':'private, no-store','x-content-type-options':'nosniff'};
const response=(status,state,fields={})=>Response.json({state,...fields},{status,headers:HEADERS});
const MAX_MARK=100;
const MAX_COMMAND_BYTES=20000;
const EVENT_KEY=/^request:[A-Za-z0-9._:-]{8,128}:(?:[1-9][0-9]?|100)$/;

export function workNotificationEvents(source){
  const feed=projectWorkMerchantInbox(source);
  if(feed.notification_events_version!==1)throw Error('notification_source_unavailable');
  return feed.records.flatMap(row=>[
    {revision:1,kind:'request_received',occurred_at:row.submitted_at},
    ...row.customer_reply_events.map(([revision,occurred_at])=>({
      revision,kind:'customer_reply',occurred_at,
    })),
  ].map(event=>({
    ...event,event_key:'request:'+row.submission_id+':'+event.revision,
    submission_id:row.submission_id,
    request_type:row.request_type==='event'?'event':'custom_order',
  }))).sort((a,b)=>b.occurred_at.localeCompare(a.occurred_at)||
    b.revision-a.revision||a.event_key.localeCompare(b.event_key));
}

async function commandKeys(request){
  if(!request.headers.get('content-type')?.startsWith('application/json'))
    throw Error('invalid_command');
  const reader=request.body?.getReader();
  if(!reader)throw Error('invalid_command');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,body='';
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      bytes+=value.length;
      if(bytes>MAX_COMMAND_BYTES){await reader.cancel();throw Error('invalid_command');}
      body+=decoder.decode(value,{stream:true});
    }
    body+=decoder.decode();
  }finally{reader.releaseLock();}
  const input=JSON.parse(body);
  if(!Array.isArray(input?.keys)||input.keys.length<1||input.keys.length>MAX_MARK||
    input.keys.some(key=>typeof key!=='string'||!EVENT_KEY.test(key)))
    throw Error('invalid_command');
  return [...new Set(input.keys)];
}

/** @param {{
 * request:Request, enabled:boolean, authenticate:{admin:(request:Request)=>Promise<{session:any}>},
 * db:any, readSource:()=>Promise<any>
 * }} options */
export async function handleWorkNotifications({request,enabled,authenticate,db,readSource}){
  if(!enabled)return response(503,'unavailable');
  const writing=request.method==='POST';
  if(!writing&&request.method!=='GET')return response(405,'invalid_request');
  if(writing&&request.headers.get('origin')!==new URL(request.url).origin)
    return response(403,'access_denied');
  const {session}=await authenticate.admin(request);
  const access=await readWorkMerchantPermission({db,session,action:'requests.read'});
  if(!access.allowed||access.role!=='owner')
    return response(access.code==='authority_unavailable'?503:403,'unavailable');
  const {shop,staffId}=requireWorkMerchantIdentity(session);
  let keys=[];
  if(writing){
    try{keys=await commandKeys(request);}
    catch{return response(400,'invalid_request');}
  }
  try{
    const events=workNotificationEvents(await readSource());
    const eligible=new Set(events.map(event=>event.event_key));
    if(keys.some(key=>!eligible.has(key)))return response(409,'source_changed');
    if(writing){
      await db.prepare('INSERT INTO jill_work_notification_reads (shop,staff_id,event_key,read_at_ms) '+
        'SELECT ?, ?, value, ? FROM json_each(?) WHERE true '+
        'ON CONFLICT(shop,staff_id,event_key) DO NOTHING')
        .bind(shop,staffId,Date.now(),JSON.stringify(keys)).run();
    }
    const rows=await db.prepare('SELECT event_key FROM jill_work_notification_reads '+
      'WHERE shop=? AND staff_id=? AND event_key IN (SELECT value FROM json_each(?))')
      .bind(shop,staffId,JSON.stringify([...eligible])).all();
    if(!Array.isArray(rows?.results))throw Error('unavailable');
    const read=new Set(rows.results.map(row=>row.event_key));
    const unread=events.filter(event=>!read.has(event.event_key));
    return response(200,'ready',{
      unread:unread.length,
      unread_messages:unread.filter(event=>event.kind==='customer_reply').length,
      events:events.map(event=>({...event,read:read.has(event.event_key)})),
    });
  }catch{return response(503,'unavailable');}
}
