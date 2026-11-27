import {Fragment,type ReactNode} from "react";
import {dateLabel,shortTimeLabel} from "../../../inbox-display.mjs";
import {workPlanningDay} from "../../../work-hq-home-priorities.mjs";

export type WorkMessageItem={id:string;author:string;text:string;at:string};
export function WorkMessageTimeline({items,name,renderActions}:{
  items:WorkMessageItem[];name?:string|null;renderActions?:(item:WorkMessageItem)=>ReactNode;
}){
  if(items.length===0)return <p className="jill-messages__placeholder">No verified messages in this conversation.</p>;
  const days=new Map<string,WorkMessageItem[]>();
  for(const item of items){
    const day=workPlanningDay(new Date(item.at));
    const entries=days.get(day)??[];
    entries.push(item);
    days.set(day,entries);
  }
  return <ol className="jill-messages__timeline">{[...days].map(([day,events])=>
    <Fragment key={day}>
      <li className="jill-messages__day"><time dateTime={day}>{dateLabel(day)}</time></li>
      {events.map(item=><li key={item.id} className="jill-messages__bubble"
        data-author={item.author==="customer"?"customer":"jill"}>
        <div><strong>{item.author==="customer"?name||"Customer":"JILL"}</strong>
          <time dateTime={item.at} title={dateLabel(item.at,{includeTime:true})}>{shortTimeLabel(item.at)}</time></div>
        <p>{item.text}</p>
        {renderActions?.(item)}
      </li>)}
    </Fragment>)}</ol>;
}
