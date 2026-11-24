import {useEffect,useState} from "react";
import {useFetcher} from "react-router";

type SearchPage={ok:boolean;code:string;tag?:string;matches?:string[];
  scanned?:number;total?:number;next_cursor?:number|null;snapshot?:string};
type SearchProgress={tag:string;query:string;matches:string[];scanned:number;
  total:number;next_cursor:number|null;snapshot:string;error:string};

// Both inboxes use the signed, bounded detail search. Submit customer terms
// only on demand and keep matched IDs scoped to the current query.
export function useWorkRequestDetailSearch(total:number){
  const {data,submit,state}=useFetcher<SearchPage>();
  const [search,setSearch]=useState<SearchProgress|null>(null);
  const searching=state!=="idle";

  const startSearch=(query:string)=>{
    const term=query.trim();
    if(term.length<2||searching)return;
    const tag=crypto.randomUUID();
    setSearch({tag,query:term,matches:[],scanned:0,total,
      next_cursor:0,snapshot:"",error:""});
    submit({q:term,cursor:"0",snapshot:"",tag},
      {method:"post",action:"/app/requests/search"});
  };
  const loadMore=()=>{
    if(!search||search.next_cursor===null||searching)return;
    submit({q:search.query,cursor:String(search.next_cursor),
      snapshot:search.snapshot,tag:search.tag},
      {method:"post",action:"/app/requests/search"});
  };

  useEffect(()=>{
    if(!data)return;
    setSearch(current=>{
      if(!current||(data.tag&&data.tag!==current.tag))return current;
      // An authorization failure may intentionally omit the request tag.
      if(!data.ok||data.tag!==current.tag)return {...current,
        matches:[],error:"Search could not be verified. Refresh before searching again.",next_cursor:null};
      return {...current,error:"",scanned:current.scanned+(data.scanned??0),
        total:data.total??current.total,matches:[...new Set([...current.matches,...(data.matches??[])])],
        next_cursor:data.next_cursor??null,snapshot:data.snapshot??current.snapshot};
    });
  },[data]);

  return {search,searching,startSearch,loadMore,clearSearch:()=>setSearch(null)};
}
