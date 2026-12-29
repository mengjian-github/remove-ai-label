import { Zip, ZipPassThrough, strToU8 } from "fflate";
import type { Audit, MetaField } from "./photoMeta";

export type Access={tier:"free"|"pro"|"studio",limit:number,mb:15|50,ref:string,remaining:number,unavailable?:boolean};
export const BASIC:Access={tier:"free",limit:10,mb:15,ref:"",remaining:0};
export async function checkAccess():Promise<Access>{
  try {
    const response=await fetch("/api/pay/plan",{credentials:"same-origin",cache:"no-store",headers:{accept:"application/json"}});
    if(!response.ok)throw Error("plan");
    const data=await response.json();
    if(data.tier==="free")return BASIC;
    const limit=data.tier==="pro"?200:data.tier==="studio"?500:0;
    if(!limit || data.plan!==data.tier || data.batch_limit!==limit || data.monthly!==limit ||
      !data.zip_batches || !data.batch_report || !/^[0-9a-f]{64}$/.test(data.access_ref) ||
      !Number.isSafeInteger(data.remaining)||data.remaining<0||data.remaining>limit)throw Error("plan");
    return {tier:data.tier,limit,mb:data.max_file_mb===50?50:15,ref:data.access_ref,remaining:data.remaining};
  }catch{return {...BASIC,unavailable:true}}
}

export async function confirmBatch(access:Access,n:number,key:string){
  const r=await fetch("/api/pay/batch",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({ref:access.ref,n,key})});
  const b=await r.json();
  if(r.status===409)throw Error("monthly");
  if(!r.ok||!b.ok||b.access_ref!==access.ref||!Number.isSafeInteger(b.remaining)||b.remaining<0||b.remaining>access.limit)throw Error("access");
  return b.remaining as number;
}
export type Archive={url:string;name:string;copies:number};
type ExportCopy={name:string;url:string;after:Audit;kept:MetaField[];removed:MetaField[]};
const describe=(field:MetaField)=>({source:field.source,name:field.name});
const entryName=(n:number,name:string)=>{
  const base=name.split(/[\\/]/).pop()!.replace(/[^\w.-]/g,"_").replace(/^\.+/,"").slice(-183);
  return String(n).padStart(3,"0")+"-"+(base||"photo");
};

export async function createArchives(results:ExportCopy[],pending:()=>boolean){
  const outputs:Archive[]=[];
  let chunks:BlobPart[]=[],size=0,entries:unknown[]=[],failure:Error|null=null;
  const open=()=>new Zip((err,part)=>{
    if(err){failure=err;return}
    size+=part.byteLength;
    chunks.push(part as BlobPart);
  });
  let zip=open();
  const write=(name:string,bytes:Uint8Array)=>{
    const entry=new ZipPassThrough(name);
    zip.add(entry);entry.push(bytes,true);
    if(failure)throw failure;
  };
  const finish=()=>{
    write("review.json",strToU8(JSON.stringify({copies:entries},null,2)));
    zip.end();
    if(failure || !size)throw Error("pack");
    const url=URL.createObjectURL(new Blob(chunks,{type:"application/zip"}));
    outputs.push({url,name:"checked-photos-"+(outputs.length+1)+".zip",copies:entries.length});
    size=0;chunks=[];entries=[];zip=open();
  };
  try{
    for(const [i,r] of results.entries()){
      if(!pending())throw Error("cancelled");
      if(!r.url.startsWith("blob:"))throw Error("nonlocal");
      const b=await (await fetch(r.url)).arrayBuffer();
      if(b.byteLength!==r.after.sizeBytes)throw Error("size");
      if(entries.length&&size+b.byteLength>192*1024*1024)finish();
      const path=entryName(i+1,r.name);
      write(path,new Uint8Array(b));
      entries.push({path,width:r.after.width,height:r.after.height,before:r.kept.length+r.removed.length,removed:r.removed.map(describe),after:r.after.fields.map(describe)});
    }
    if(entries.length)finish();
    return outputs;
  }catch(e){
    for(const copy of outputs)URL.revokeObjectURL(copy.url);
    throw e;
  }
}
