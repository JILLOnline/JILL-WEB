import {useEffect,useRef,useState} from "react";
import {useFetcher} from "react-router";

export type WorkManagementFolder={folder_id:string;name:string;revision:number};
type FolderCommand={folder_id:string;name:string;expected_revision:number;operation_id:string};
type Result={ok:boolean;code:string};

export function WorkManagementFolders({folders,selectedFolder,selectFolder,action,summary,navigationLabel,onSaved}:{
  folders:WorkManagementFolder[];selectedFolder:string;selectFolder:(id:string)=>void;
  action:string;summary:string;navigationLabel:string;onSaved?:()=>void;
}){
  const fetcher=useFetcher<Result>({key:"work-management-folders:"+action});
  const [name,setName]=useState("");
  const [target,setTarget]=useState("");
  const [pending,setPending]=useState<FolderCommand|null>(null);
  const [notice,setNotice]=useState("");
  const lastResult=useRef<Result|undefined>(undefined);
  const folder=folders.find(item=>item.folder_id===target);
  const send=(command:FolderCommand)=>{
    setPending(command);
    fetcher.submit(command,{method:"post",action,encType:"application/json"});
  };
  useEffect(()=>{
    const result=fetcher.data;
    if(fetcher.state!=="idle"||!result||result===lastResult.current)return;
    lastResult.current=result;
    if(result.ok){
      setPending(null);
      setNotice("Folder saved.");
      setTarget("");
      setName("");
      onSaved?.();
    }else if(result.code==="folder_unconfirmed")setNotice("Folder change could not be confirmed. Retry original change.");
    else{
      setPending(null);
      setNotice(result.code==="folder_name_in_use"?"That folder name is already in use.":
        result.code==="invalid_folder_name"?"Choose a unique folder name of 1–60 characters.":
        "Folder could not be saved. Check the latest folder names and try again.");
      onSaved?.();
    }
  },[fetcher.data,fetcher.state,onSaved]);
  return <>
    {folders.length>0&&<nav className="jill-inbox__views" aria-label={navigationLabel}>
      {folders.map(item=><button type="button" key={item.folder_id}
        aria-pressed={selectedFolder===item.folder_id} onClick={()=>selectFolder(item.folder_id)}>
        {item.name}
      </button>)}
    </nav>}
    <details>
      <summary>{summary}</summary>
      <form className="jill-inbox__selection-bar" onSubmit={event=>{
        event.preventDefault();
        if(!name.trim()||pending||fetcher.state!=="idle")return;
        send({folder_id:folder?.folder_id??"folder:"+crypto.randomUUID(),
          name,expected_revision:folder?.revision??0,operation_id:"jill:work:folder:"+crypto.randomUUID()});
      }}>
        <label>Folder <select aria-label="Folder to manage" value={target} disabled={Boolean(pending)}
          onChange={event=>{
            setTarget(event.target.value);
            setName(folders.find(item=>item.folder_id===event.target.value)?.name??"");
          }}>
          <option value="">New folder</option>
          {folders.map(item=><option key={item.folder_id} value={item.folder_id}>{item.name}</option>)}
        </select></label>
        <label>Folder name <input value={name} required maxLength={60} disabled={Boolean(pending)}
          onChange={event=>setName(event.target.value)}/></label>
        <button type="submit" disabled={Boolean(pending)||!name.trim()}>
          {folder?"Rename folder":"Create folder"}
        </button>
        {pending&&fetcher.state==="idle"&&<button type="button"
          onClick={()=>send(pending)}>Retry original change</button>}
      </form>
      {notice&&<p role="status">{notice}</p>}
    </details>
  </>;
}
