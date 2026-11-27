export async function readBoundedCommand(request:Request){
  if(request.headers.get("content-type")?.split(";")[0]!=="application/json")throw Error("invalid");
  const reader=request.body?.getReader();
  if(!reader)throw Error("invalid");
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let size=0,text="";
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>8192){await reader.cancel();throw Error("invalid");}
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  }finally{reader.releaseLock();}
}
