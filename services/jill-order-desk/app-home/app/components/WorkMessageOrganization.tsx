import {useEffect,useRef,useState} from "react";
import {useFetcher} from "react-router";
import {WorkMessageTimeline,type WorkMessageItem} from "./WorkMessageTimeline";

export type MessageOrganizationState={submission_id:string;is_removed:boolean;is_trashed:boolean;
  folder:"inbox"|"follow_up";management_revision:number};
type Action="remove"|"restore"|"trash"|"restore_trash"|"move_follow_up"|"move_inbox";
type Operation={submission_id:string;action:Action;source_revision:number;
  management_revision:number;operation_id:string};
type Outcome={results?:{operation_id:string;outcome:string}[]};
type Folder="inbox"|"follow_up"|"archive"|"trash";

const PAGE_SIZE=25;
const labels:Record<Action,string>={
  remove:"Archive",restore:"Restore from Archive",trash:"Move to Trash",
  restore_trash:"Restore from Trash",move_follow_up:"Move to Follow-up",move_inbox:"Move to Inbox",
};
const actions:Record<Folder,Action[]>={
  inbox:["move_follow_up","remove","trash"],follow_up:["move_inbox","remove","trash"],
  archive:["restore","trash"],trash:["restore_trash"],
};
const folderFor=(state?:MessageOrganizationState):Folder=>state?.is_trashed?"trash":
  state?.is_removed?"archive":state?.folder??"inbox";

export function WorkMessageOrganization({items,name,submissionId,threadRevision,states,onChanged,kind="request"}:{
  items:WorkMessageItem[];name?:string|null;submissionId:string;threadRevision:number;
  states:MessageOrganizationState[];onChanged:()=>void;kind?:"request"|"contact";
}){
  const fetcher=useFetcher<Outcome>();
  const handled=useRef<Outcome|undefined>(undefined);
  const pageCheckbox=useRef<HTMLInputElement>(null);
  const [folder,setFolder]=useState<Folder>("inbox");
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState<Set<string>>(()=>new Set());
  const [pending,setPending]=useState<Operation[]>([]);
  const [notice,setNotice]=useState("");
  const [choice,setChoice]=useState<Action|"">("");
  const stateById=new Map(states.map(state=>[state.submission_id,state]));
  const keyFor=(item:WorkMessageItem)=>`${submissionId}:${item.id}`;
  const filtered=items.filter(item=>folderFor(stateById.get(keyFor(item)))===folder);
  const lastPage=Math.max(0,Math.ceil(filtered.length/PAGE_SIZE)-1);
  const currentPage=Math.min(page,lastPage);
  const start=currentPage*PAGE_SIZE;
  const visible=filtered.slice(start,start+PAGE_SIZE);
  const checked=visible.filter(item=>selected.has(item.id));
  const allChecked=visible.length>0&&checked.length===visible.length;
  const busy=pending.length>0||fetcher.state!=="idle";
  useEffect(()=>{
    if(pageCheckbox.current)pageCheckbox.current.indeterminate=checked.length>0&&!allChecked;
  },[checked.length,allChecked]);

  const send=(operations:Operation[])=>{
    setPending(operations);
    setNotice("");
    const action=kind==="contact"?"/app/messages/contact/"+encodeURIComponent(submissionId):
      "/app/requests/thread?"+new URLSearchParams({submission_id:submissionId});
    fetcher.submit({operations},{method:"post",encType:"application/json",action});
  };
  const organize=(action:Action,targets:WorkMessageItem[])=>{
    if(busy||targets.length===0)return;
    send(targets.map(item=>{
      const key=keyFor(item);
      return {submission_id:key,action,source_revision:threadRevision,
        management_revision:stateById.get(key)?.management_revision??0,
        operation_id:`jill:work:${kind==="contact"?"contact-message-archive":"message-archive"}:${action}:${crypto.randomUUID()}`};
    }));
  };
  useEffect(()=>{
    if(!pending.length||fetcher.state!=="idle"||!fetcher.data||handled.current===fetcher.data)return;
    handled.current=fetcher.data;
    const outcomes=new Map(fetcher.data.results?.map(result=>[result.operation_id,result.outcome]));
    const unresolved=pending.filter(operation=>{
      const outcome=outcomes.get(operation.operation_id);
      return !outcome||outcome==="unconfirmed"||outcome==="source_unavailable";
    });
    const saved=pending.filter(operation=>["committed","already_committed"]
      .includes(outcomes.get(operation.operation_id)??""));
    setPending(unresolved);
    setSelected(previous=>new Set([...previous].filter(id=>
      !saved.some(operation=>operation.submission_id===`${submissionId}:${id}`))));
    setNotice(`${saved.length} of ${pending.length} messages updated.`+
      (unresolved.length?` Retry ${unresolved.length} unconfirmed operations.`:
        saved.length<pending.length?" Review the refreshed conversation before trying again.":""));
    onChanged();
  },[fetcher.state,fetcher.data,pending,submissionId,onChanged]);

  const changePage=(next:number)=>{setPage(next);setSelected(new Set());setChoice("");};
  return <>
    <div className="jill-messages__item-tools" aria-label="Organize customer messages">
      <label>Message folder
        <select value={folder} onChange={event=>{
          setFolder(event.target.value as Folder);changePage(0);
        }}>
          <option value="inbox">Inbox</option><option value="follow_up">Follow-up</option>
          <option value="archive">Archive</option><option value="trash">Trash</option>
        </select>
      </label>
      <label><input type="checkbox" ref={pageCheckbox} checked={allChecked}
        disabled={busy||!visible.length} onChange={event=>setSelected(new Set(
          event.target.checked?visible.map(item=>item.id):[]))}/> Select visible messages</label>
      <span role="status">{checked.length} selected</span>
      <label>Action
        <select aria-label="Action for selected messages" value={choice}
          disabled={busy||!checked.length} onChange={event=>setChoice(event.target.value as Action|"")}>
          <option value="">Choose an action</option>
          {actions[folder].map(action=><option key={action} value={action}>{labels[action]}</option>)}
        </select>
      </label>
      <button type="button" disabled={busy||!checked.length||!choice}
        onClick={()=>{if(choice)organize(choice,checked);}}>Apply to selected</button>
      {pending.length>0&&fetcher.state==="idle"&&<button type="button" onClick={()=>send(pending)}>
        Retry original message operations</button>}
      <p className="jill-messages__hint">Message folders are private to HQ. Customers keep access to the original conversation.</p>
      {notice&&<p role="status">{notice}</p>}
    </div>
    <WorkMessageTimeline items={visible} name={name} renderActions={item=>
      <div className="jill-messages__item-actions">
        <label><input type="checkbox" checked={selected.has(item.id)} disabled={busy}
          aria-label={`Select message version ${item.id}`}
          onChange={event=>{
            const checked=event.target.checked;
            setSelected(previous=>{
              const next=new Set(previous);
              if(checked)next.add(item.id);else next.delete(item.id);
              return next;
            });
          }}/> Select message</label>
        <label>Action
          <select aria-label={`Action for message version ${item.id}`} value="" disabled={busy}
            onChange={event=>{
              const action=event.target.value as Action|"";
              if(action)organize(action,[item]);
            }}>
            <option value="">Choose an action</option>
            {actions[folder].map(action=><option key={action} value={action}>{labels[action]}</option>)}
          </select>
        </label>
      </div>}/>
    {lastPage>0&&<div className="jill-messages__pagination">
      <span>{start+1}–{start+visible.length} of {filtered.length} messages</span>
      <div><button type="button" disabled={currentPage===0} onClick={()=>changePage(currentPage-1)}>Previous</button>
        <button type="button" disabled={currentPage===lastPage} onClick={()=>changePage(currentPage+1)}>Next</button></div>
    </div>}
  </>;
}
