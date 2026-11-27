import {Link,useSearchParams} from "react-router";
import {type ContactSource} from "../work-contact-navigation";

export function WorkContactPaging({source}:{source:ContactSource|null|undefined}){
  const [params]=useSearchParams();
  const page=source?.page??0;
  const hasNext=source?.has_more===true&&page<9999;
  if(!page&&!hasNext)return null;
  const path=(target:number)=>{
    const next=new URLSearchParams(params);
    next.delete("submission_id");
    next.delete("contact_ticket_id");
    if(target>0)next.set("contact_page",String(target));else next.delete("contact_page");
    return "?"+next.toString();
  };
  return <nav aria-label="Contact Us results pages" className="jill-messages__pagination">
    <span>Contact Us page {page+1}</span>
    <div>
      {page>0&&<Link to={path(page-1)}>Newer Contact Us results</Link>}
      {hasNext&&<Link to={path(page+1)}>Older Contact Us results</Link>}
    </div>
  </nav>;
}
