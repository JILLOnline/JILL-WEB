import {useEffect,useRef,useState} from "react";
import {Link,useFetcher,useRevalidator} from "react-router";
import {createPortal} from "react-dom";
import {JillChevronDown} from "./JillChevronDown";
import {
  WORK_INTERNAL_STAGES,WORK_STATUS_TRANSITIONS,
} from "../../../merchant-command-contract.mjs";
import {
  customerStatusLabel,internalStatusLabel,
} from "../../../inbox-display.mjs";
import {verifiedMerchantMessageAcknowledgment}
  from "../../../../../shared/work-merchant-message-receipt.mjs";

type RequestRecord={
  submission_id:string;revision:number;customer_status:string;internal_status:string;
};
type Result={ok:boolean;code:string;revision?:number;email_status?:string;
  operation_id?:string;submission_id?:string};
const STATUS_OPTIONS=WORK_STATUS_TRANSITIONS as Record<string,string[]>;
const INTERNAL=WORK_INTERNAL_STAGES as string[];

export function WorkRequestQuickActions({
  record,enabled,compact=false,direct=false,messageOnly=false,onMessageCommitted,
  editorHost=null,unavailableReason,
}:{record:RequestRecord;enabled:boolean;compact?:boolean;direct?:boolean;
  messageOnly?:boolean;onMessageCommitted?:()=>void;
  editorHost?:HTMLDivElement|null;unavailableReason?:string}){
  const fetcher=useFetcher<Result>();
  const revalidator=useRevalidator();
  const lastRefresh=useRef<string|null>(null);
  const notifiedMessage=useRef<string|null>(null);
  const quickMenu=useRef<HTMLDetailsElement|null>(null);
  const messageTrigger=useRef<HTMLButtonElement|null>(null);
  const statusTrigger=useRef<HTMLButtonElement|null>(null);
  const editorPanel=useRef<HTMLElement|null>(null);
  const [status,setStatus]=useState(record.customer_status);
  const [stage,setStage]=useState(record.internal_status);
  const [publicNote,setPublicNote]=useState("");
  const [internalNote,setInternalNote]=useState("");
  const [message,setMessage]=useState("");
  const [handoff,setHandoff]=useState("");
  const [panel,setPanel]=useState<"status"|"message"|null>(messageOnly?"message":null);
  const operation=useRef<string|null>(null);
  const submitted=useRef<{id:string;sourceRevision:number;payload:URLSearchParams}|null>(null);
  const pending=fetcher.state!=="idle";
  const result=fetcher.data;
  const attempt=submitted.current;
  const completed=attempt!==null&&result?.ok===true&&
    result.submission_id===record.submission_id&&result.operation_id===attempt.id&&
    typeof result.revision==="number"&&Number.isSafeInteger(result.revision)&&
    result.revision>attempt.sourceRevision&&result.revision<=100;
  const confirmedRevision=completed?fetcher.data?.revision:undefined;
  const awaitingRefresh=typeof confirmedRevision==="number" &&
    record.revision<confirmedRevision;
  useEffect(()=>{
    setStatus(record.customer_status);
    setStage(record.internal_status);
    operation.current=null;
  },[record.revision,record.customer_status,record.internal_status]);
  useEffect(()=>{
    if(completed){
      operation.current=null;
      setPublicNote("");setInternalNote("");setMessage("");setHandoff("");
    }
  },[result,completed]);
  // Re-load ONLY verified canonical metadata after a confirmed source commit.
  // Other Worker isolates may briefly have a prior 20-second source snapshot.
  // Never show an optimistic status as if Google had committed it.
  useEffect(()=>{
    const id=fetcher.data?.operation_id;
    if(fetcher.state==="idle" && completed && awaitingRefresh &&
       typeof id==="string" && lastRefresh.current!==id) {
      lastRefresh.current=id;
      revalidator.revalidate();
    }
  },[fetcher.state,fetcher.data,completed,awaitingRefresh,revalidator]);

  const submit=(kind:"status"|"message")=>{
    if(!enabled||pending||awaitingRefresh||record.revision>=100)return;
    if(kind==="message" && !message.trim())return;
    // A commit may have advanced the feed even when its receipt was lost.
    // Reconcile the original message payload and operation before sending it again.
    const retryOriginal=kind==="message"&&attempt?.payload.get("kind")==="message"&&
      attempt.payload.get("public_note")===message.trim()&&
      (result?.code==="commit_unconfirmed"||(result?.ok===true&&!completed));
    const prefix="jill:hq:"+kind+":";
    const operationId=retryOriginal?attempt.id:
      operation.current?.startsWith(prefix)?operation.current:prefix+crypto.randomUUID();
    operation.current=operationId;
    const payload=retryOriginal?attempt.payload:new URLSearchParams({
      kind,submission_id:record.submission_id,
      operation_id:operationId,
      expected_revision:String(record.revision),
      current_status:record.customer_status,
      customer_status:kind==="message"?record.customer_status:status,
      internal_status:kind==="message"?record.internal_status:stage,
      public_note:kind==="message"?message.trim():publicNote.trim(),
      internal_note:kind==="message"?"":internalNote.trim(),
      handoff_reference:kind==="message"?"":handoff.trim(),
    });
    if(!retryOriginal)submitted.current={id:operationId,sourceRevision:record.revision,payload};
    fetcher.submit(payload,{
      method:"post",action:"/app/requests/command",
      encType:"application/x-www-form-urlencoded",
    });
  };
  // Refresh the SAME Owner-verified thread only after a source-acknowledged
  // message revision. Never call this for a failed/uncertain email receipt.
  useEffect(()=>{
    if(fetcher.state!=="idle"||!completed||!onMessageCommitted||!attempt)return;
    const acknowledged=verifiedMerchantMessageAcknowledgment({
      result,previousRevision:attempt.sourceRevision,
    });
    if(!acknowledged||notifiedMessage.current===acknowledged.operation_id)return;
    notifiedMessage.current=acknowledged.operation_id;
    onMessageCommitted();
  },[fetcher.state,result,attempt,completed,onMessageCommitted]);
  const choices=[record.customer_status,...(STATUS_OPTIONS[record.customer_status]||[])];
  const onEdit=()=>{operation.current=null;};
  const openPanel=(next:"status"|"message")=>{
    setPanel(current=>current===next?null:next);
    // Collapse the compact menu after choosing an action; show its existing
    // status/message editor below instead of obscuring it with menu controls.
    if(quickMenu.current)quickMenu.current.open=false;
  };
  const editorVisible=panel!==null||fetcher.data!==undefined||awaitingRefresh;
  useEffect(()=>{
    const editor=editorPanel.current;
    if(!panel||!editor)return;
    const field=editor.querySelector<HTMLElement>("select:not(:disabled), textarea:not(:disabled)");
    (field??editor).focus();
  },[panel,editorHost]);
  const editor=<>
    {!enabled&&<p className="jill-actions__hint">
      {unavailableReason??(messageOnly?"Replies are unavailable in this WORK version.":
        "Status updates and messages require the verified WORK write connection.")}
    </p>}
    {panel==="status"&&<div className="jill-actions__body jill-actions__body--status">
      <label>Customer status
        <span className="jill-ui__select">
        <select value={status} disabled={!enabled||pending||awaitingRefresh}
          onChange={e=>{onEdit();setStatus(e.target.value);}}>
          {choices.map(value=><option key={value} value={value}>{customerStatusLabel(value)}</option>)}
        </select>
        <JillChevronDown/>
        </span>
      </label>
      <label>Internal stage
        <span className="jill-ui__select">
        <select value={stage} disabled={!enabled||pending||awaitingRefresh}
          onChange={e=>{onEdit();setStage(e.target.value);}}>
          {INTERNAL.map(value=><option key={value} value={value}>{internalStatusLabel(value)}</option>)}
        </select>
        <JillChevronDown/>
        </span>
      </label>
      <label className="jill-actions__field--public">Customer-visible status note (optional)
        <textarea value={publicNote} maxLength={500} disabled={!enabled||pending||awaitingRefresh}
          onChange={e=>{onEdit();setPublicNote(e.target.value);}} rows={direct?1:2}/>
      </label>
      <label className="jill-actions__field--private">Private production note (optional)
        <textarea value={internalNote} maxLength={2000} disabled={!enabled||pending||awaitingRefresh}
          onChange={e=>{onEdit();setInternalNote(e.target.value);}} rows={direct?1:2}/>
      </label>
      {status==="completed"&&<label className="jill-actions__field--handoff">Handoff reference (required)
        <input value={handoff} maxLength={256} disabled={!enabled||pending||awaitingRefresh}
          onChange={e=>{onEdit();setHandoff(e.target.value);}}/>
      </label>}
      <button className="jill-actions__primary jill-actions__save" type="button"
        disabled={!enabled||pending||awaitingRefresh||record.revision>=100||
          (status===record.customer_status && stage===record.internal_status &&
           !publicNote.trim() && !internalNote.trim()) ||
          (status==="completed"&&!handoff.trim())}
        onClick={()=>submit("status")}>
        {pending?"Saving…":direct?"Save":"Save verified update"}
      </button>
    </div>}
    {panel==="message"&&<div className="jill-actions__body jill-actions__body--message">
      <label>Message to customer
        <textarea rows={direct?1:messageOnly?3:4} maxLength={500} value={message}
          aria-describedby={direct?"jill-message-delivery-"+record.submission_id:undefined}
          placeholder={messageOnly?"Type a reply…":"Write a warm, clear update about this request…"}
          disabled={!enabled||pending||awaitingRefresh}
          onChange={e=>{onEdit();setMessage(e.target.value);}}/>
      </label>
      <p className={"jill-actions__hint"+(direct?" jill-actions__hint--composer":"")}
        id={"jill-message-delivery-"+record.submission_id}>
        {messageOnly?"Replies appear in My JILL after they are recorded. Email delivery is tracked separately.":
          "After confirmation the message appears in My JILL. Email is queued in the WORK outbox until the provider confirms delivery."}
      </p>
      <button className="jill-actions__primary" type="button"
        disabled={!enabled||pending||awaitingRefresh||!message.trim()||record.revision>=100}
        onClick={()=>submit("message")}>
        {pending?"Recording…":direct?"Send":messageOnly?"Send reply":"Post to My JILL + queue email"}
      </button>
    </div>}
    {result && !pending && <p className={"jill-actions__feedback"+
      (completed?" jill-actions__feedback--ok":"")} role="status">
      {completed?result.email_status==="queued"?
        "Saved in My JILL. Email queued, not yet sent.":
        "Saved in the verified request history.":
        result.code==="stale_revision"?
          "Someone updated this request. Refresh before retrying.":
          "Not confirmed. No success is assumed. Retry using the same operation or refresh."}
    </p>}
    {awaitingRefresh&&<div className="jill-actions__refresh" role="status">
      Revision {confirmedRevision} was committed. Waiting for the latest
      verified request snapshot before allowing another edit.
      <button type="button" disabled={revalidator.state!=="idle"}
        onClick={()=>revalidator.revalidate()}>
        {revalidator.state==="idle"?"Refresh latest status":"Refreshing…"}
      </button>
    </div>}
  </>;
  return <>
  <section className={"jill-actions"+(compact?" jill-actions--compact":"")+
    (direct?" jill-actions--direct":"")}
    aria-label="Manage request">
    {messageOnly
      ? null
      : direct
      ? <div className="jill-actions__direct-buttons" aria-label="Direct request actions">
          <button ref={messageTrigger} type="button" className="jill-actions__direct-message"
            onClick={()=>openPanel("message")} aria-expanded={panel==="message"}
            aria-controls={editorHost?.id}>
            Message customer
          </button>
          <button ref={statusTrigger} type="button" className="jill-actions__direct-status"
            onClick={()=>openPanel("status")} aria-expanded={panel==="status"}
            aria-controls={editorHost?.id}>
            Update status
          </button>
        </div>
      : compact
      ? <div className="jill-actions__quick-menu">
          <details ref={quickMenu} onKeyDown={event=>{
            if(event.key==="Escape" && event.currentTarget.open){
              event.currentTarget.open=false;
              event.currentTarget.querySelector("summary")?.focus();
            }
          }}>
            <summary>
              <span>QUICK ACTIONS</span>
              <span className="jill-actions__menu-chevron jill-ui__end-chevron" aria-hidden="true"><JillChevronDown/></span>
            </summary>
            <div className="jill-actions__menu-options" aria-label="Quick actions">
              <button type="button" onClick={()=>openPanel("status")}
                aria-expanded={panel==="status"}>Update status</button>
              <button type="button" onClick={()=>openPanel("message")}
                aria-expanded={panel==="message"}>Message customer</button>
              <Link className="jill-actions__open-link"
                to={"/app/requests/"+encodeURIComponent(record.submission_id)}>
                Open request <span aria-hidden="true">→</span>
              </Link>
            </div>
          </details>
        </div>
      : <>
          <div className="jill-actions__heading">
            <strong>Quick actions</strong>
            {!enabled&&<span>Pending secure connection</span>}
          </div>
          <div className="jill-actions__tabs">
            <button type="button" onClick={()=>openPanel("status")}
              aria-expanded={panel==="status"}>Update status</button>
            <button type="button" onClick={()=>openPanel("message")}
              aria-expanded={panel==="message"}>Message customer</button>
          </div>
        </>}
    {direct&&editorHost?null:editor}
  </section>
  {direct&&editorHost&&editorVisible?createPortal(
    <section ref={editorPanel} tabIndex={-1}
      className="jill-actions jill-inbox__editor-panel" aria-label="Request action editor"
      onKeyDown={event=>{
        if(event.key!=="Escape"||event.nativeEvent.isComposing||!panel)return;
        event.preventDefault();
        event.stopPropagation();
        setPanel(null);
        (panel==="message"?messageTrigger.current:statusTrigger.current)?.focus();
      }}>
      {editor}
    </section>,editorHost):null}
  </>;
}
