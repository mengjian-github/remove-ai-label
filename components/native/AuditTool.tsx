"use client";

// The audit-and-clean workbench. All parsing, cleaning, export and rescan run
// in the browser on the visitor's own file (components/native/photoMeta.ts);
// nothing here touches the network.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MAX_FILE_BYTES,
  MetaError,
  auditFile,
  buildTaggedSample,
  cleanFile,
  protectedField,
  removalPlan,
  fmtBytes,
} from "./photoMeta";
import type { Audit, MetaField } from "./photoMeta";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";
import { Dropzone, Fields, Field, PrimaryAction, ToolFrame } from "@/components/Layout";

import {BASIC,checkAccess,confirmBatch,createArchives,type Access,type Archive} from "./batchAccess";
type Recipe={name:string;fields:string[]};
type Recent={key:string;count:number;at:string};
const choiceKey=(f:MetaField)=>JSON.stringify([f.source,f.name]);
const validRecipe=(r:Recipe)=>typeof r?.name==="string"&&Array.isArray(r.fields)&&r.fields.every(f=>typeof f==="string");

type Stage = "idle" | "working" | "audited" | "working-export" | "done" | "error";

export default function AuditTool({ t, maxLabel }: { t: UiStrings; maxLabel: string }) {
  const [stage, setStage] = useState<Stage>("idle");
  const [status, setStatus] = useState<string>(t.statusIdle);
  const [audit, setAudit] = useState<Audit | null>(null);
  type Entry = { file:File; result:Audit; choices:Set<string> };
  type CopyResult = { after:Audit; removed:MetaField[]; kept:MetaField[]; url:string; name:string; width?:number; height?:number };
  const [items,setItems]=useState<Entry[]>([]);
  const [active,setActive]=useState(0);
  const [exports,setExports]=useState<CopyResult[]>([]);

  const [demo,setDemo]=useState(false);
  const [access,setAccess]=useState<Access>(BASIC);
  const [packages,setPackages]=useState<Archive[]>([]);
  const [useExtras,setUseExtras]=useState(true);
  const [batchKey,setBatchKey]=useState("");
  const [saved,setSaved]=useState<Recipe[]>([]);
  const [recent,setRecent]=useState<Recent[]>([]);
  const [notice,setNotice]=useState("");
  const [presetName,setPresetName]=useState("");
  const saveKey=access.ref?"audit-v1-"+access.ref:"";
  const paid=access.tier!=="free";
  const canUseBasic=items.length<=10&&items.every(e=>e.file.size<=MAX_FILE_BYTES);
  const premium=paid && !demo && (!canUseBasic || useExtras);
  const check=useRef(0);
  const refresh=useCallback(async()=>{
    const id=++check.current;
    const next=await checkAccess();
    if(id===check.current)setAccess(next);
    return next;
  },[]);
  useEffect(()=>{
    const sync=()=>void refresh();
    const shown=(event:PageTransitionEvent)=>{if(event.persisted)sync()};
    const visible=()=>{if(document.visibilityState==="visible")sync()};
    sync();
    window.addEventListener("pageshow",shown);
    document.addEventListener("visibilitychange",visible);
    window.addEventListener("audit:restored",sync);
    return ()=>{
      ++check.current;
      window.removeEventListener("pageshow",shown);
      document.removeEventListener("visibilitychange",visible);
      window.removeEventListener("audit:restored",sync);
    };
  },[refresh]);
  useEffect(()=>{
    setPresetName("");setNotice("");setSaved([]);setRecent([]);
    if(!saveKey)return;
    try{
      const recipes=JSON.parse(localStorage.getItem(saveKey)||"[]");
      if(Array.isArray(recipes))setSaved(recipes.filter(validRecipe));
      const recent=JSON.parse(localStorage.getItem(saveKey+"-recent")||"[]");
      if(Array.isArray(recent)&&access.tier==="studio")setRecent(recent.filter(r=>r&&Number.isInteger(r.count)&&typeof r.at==="string"));
    }catch{setNotice("Device storage is unavailable. You can still download copies.")}
  },[saveKey,access.tier]);

  const urls=useRef<string[]>([]);
  const discard=useCallback(()=>{
    for(const url of urls.current) URL.revokeObjectURL(url);
    urls.current=[];setPackages([]);
    setExports([]);
    setClean(null);
    setRescan(null);
  },[]);
  useEffect(()=>()=>{++generation.current;for(const url of urls.current)URL.revokeObjectURL(url);},[]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [clean, setClean] = useState<{ removed: MetaField[]; kept: MetaField[]; url: string; name: string; width?: number; height?: number } | null>(null);
  const [rescan, setRescan] = useState<Audit | null>(null);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [over, setOver] = useState(false);
  const [fileName, setFileName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const downloadRef = useRef<HTMLAnchorElement>(null);
  // No automatic download: an auto-triggered download can collide with a
  // navigation and fail it. The visible Download link is the only path.

  const reset = useCallback(() => {
    ++generation.current;
    setStage("idle");
    setStatus(t.statusIdle);
    setAudit(null);
    setSelected(new Set());
    discard();setItems([]);setActive(0);
    setError(null);
    setFileName("");
  }, [t,discard]);

  const runAudit = useCallback(async (files:File[],example=false)=>{
    setDemo(example);
    const current=++generation.current;
    setItems([]);setActive(0);setSelected(new Set());setAudit(null);
    discard();setError(null);setFileName("");setStage("working");setStatus(t.statusReading);
    let at=0;
    try {
      if(files.length>access.limit) throw Error("batch");
      setBatchKey(crypto.randomUUID());setUseExtras(!example);
      const list:Entry[]=[];
      for (const file of files) {
        if(current!==generation.current)return;
        setFileName(file.name);
        if(files.length>1)setStatus("Reading photo "+(at+1)+" of "+files.length);
        const result=await auditFile(file,access.mb);
        const initial=removalPlan(result,new Set(result.fields.map(f=>f.id)));
        list.push({file,result,choices:new Set(initial.removed.map(f=>f.id))});
        at++;
      }
      if(current!==generation.current)return;
      setItems(list);setFileName(list[0].file.name);setAudit(list[0].result);setSelected(list[0].choices);
      setStage("audited");setStatus(list[0].result.fields.length?t.statusAudited:t.noTags);
    } catch(err) {
      if(current!==generation.current)return;
      const code=err instanceof MetaError?err.code:"corrupt";
      const message=files.length>access.limit?"Choose up to "+access.limit+" photos per batch. No files were changed.":
        code==="too-large"?"This photo is too large. "+formatMessage(t.errorTooLarge,{limit:access.mb===50?"50 MB":maxLabel}):
        code==="unsupported"?t.errorUnsupported:t.errorRead;
      setError({message:files.length>1&&files.length<=access.limit ? "Photo "+(at+1)+". "+message:message,retryable:true});
      setStage("error");setStatus(t.auditFailed);
    }
  },[discard,t,maxLabel,access.limit,access.mb]);

  const onFiles=useCallback((list:FileList|null)=>{
    if(list?.length) void runAudit(Array.from(list));
  },[runAudit]);

  const onDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    setOver(false);
    onFiles(event.dataTransfer.files);
  }, [onFiles]);

  const useSample = useCallback(async () => {
    const turn=++generation.current;
    const sample=await buildTaggedSample();
    if(turn===generation.current)void runAudit([sample],true);
  }, [runAudit]);

  const toggle = useCallback((id: string, locked: boolean) => {
    if (locked || stage === "working-export") return;
    setBatchKey(crypto.randomUUID());
    discard();
    setError(null);
    setStage("audited");
    setStatus(t.statusAudited);
    const next=new Set(selected);
    if(next.has(id))next.delete(id);else next.add(id);
    setSelected(next);
    setItems(prev=>prev.map((entry,i)=>i===active?{...entry,choices:next}:entry));
  }, [stage, t,active,selected,discard]);


  function savePresets(list:Recipe[]) {
    if(!saveKey)return false;
    try{localStorage.setItem(saveKey,JSON.stringify(list));setSaved(list);return true}
    catch{setNotice("Could not save on this device. Check available storage.");return false}
  }
  function savePreset() {
    if(!audit||!paid||!saveKey)return;
    const name=presetName.trim();
    if(!name || name.length>48 || saved.some(p=>p.name===name)){setNotice("Choose a unique name, up to 48 characters.");return}
    if(access.tier==="pro"&&saved.length>=50){setNotice("Remove an old preset to add another.");return}
    const fields=audit.fields.filter(f=>selected.has(f.id)&&!protectedField(f)).map(choiceKey);
    if(!fields.length){setNotice("Select a removable field before saving.");return}
    if(savePresets([...saved,{name,fields}])){setNotice("Preset saved on this device.");setPresetName("")}
  }
  function applyPreset(preset:Recipe) {
    if(!saveKey||stage!=="audited")return;
    const next=items.map(e=>{
      const chosen=e.result.fields.filter(f=>!protectedField(f)&&preset.fields.includes(choiceKey(f)));
      const safe=removalPlan(e.result,new Set(chosen.map(f=>f.id)));
      return {...e,choices:new Set(safe.removed.map(f=>f.id))};
    });
    setItems(next);setSelected(next[active].choices);setBatchKey(crypto.randomUUID());
    setNotice("Preset applied to matching fields. Check each photo before exporting.");
  }
  function remember(n:number,key:string) {
    if(!saveKey||access.tier!=="studio")return;
    const next=[{count:n,at:new Date().toISOString(),key},...recent.filter(r=>r.key!==key)].slice(0,50);
    try{localStorage.setItem(saveKey+"-recent",JSON.stringify(next));setRecent(next)}
    catch{setNotice("History couldn't be saved on this device. Your download is ready.")}
  }

  function showEntry(i:number){
    if(stage==="working-export"||!items[i])return;
    const entry=items[i];setActive(i);setFileName(entry.file.name);setAudit(entry.result);
    setSelected(entry.choices);setError(null);
    const copy=exports[i]??null;
    setClean(copy);setRescan(copy?.after??null);
    setStatus(copy?t.statusDone:entry.result.fields.length?t.statusAudited:t.noTags);
    setStage(copy?"done":"audited");
  }

  const plan = useMemo(() => audit && removalPlan(audit, selected), [audit, selected]);
  const sharedFields = useMemo(() => {
    if (!audit || !plan) return [];
    const protectedBlocks = new Set(plan.kept.filter(protectedField).flatMap(f => f.carriers));
    return plan.kept.filter(f => !protectedField(f) &&
      (selected.has(f.id) || f.carriers.some(c => protectedBlocks.has(c))));
  }, [audit, plan, selected]);

  const exportClean = useCallback(async () => {
    if (!audit || !items.length || stage!=="audited")return;
    const current=++generation.current;
    setStage("working-export");setStatus(t.statusCleaning);setError(null);
    const results:CopyResult[]=[];
    let packed:Archive[]=[];
    let problem="";
    if(!canUseBasic&&!premium){setStage("audited");setStatus(t.auditFailed);setError({message:"Check your plan or select a smaller batch.",retryable:true});return}
    let completed=false;
    try {
      for(const entry of items){
        if(current!==generation.current)return;
        const before=entry.result;
        const bytes=new Uint8Array(await entry.file.arrayBuffer());
        const result=cleanFile(bytes,before,entry.choices);
        const name=cleanName(before.name,before.format);
        const type=before.format==="JPEG"?"image/jpeg":before.format==="PNG"?"image/png":"image/webp";
        const file=new File([result.bytes as BlobPart],name,{type});
        const after=await auditFile(file,access.mb);
        if(current!==generation.current)return;
        const summary=(fields:MetaField[])=>JSON.stringify(fields.map(f=>[f.source,f.name,f.value]));
        if(after.format!==before.format||after.width!==before.width||after.height!==before.height||
           summary(after.fields)!==summary(result.kept)) throw Error("rescan");
        results.push({after,removed:result.removed,kept:result.kept,url:URL.createObjectURL(file),name,width:after.width,height:after.height});
      }
      if(premium){
        packed=await createArchives(results,()=>current===generation.current);
        if(current!==generation.current)return;
        problem="Could not verify this export. Retry to check the same batch without counting it twice.";
        let remaining;
        try {remaining=await confirmBatch(access,results.length,batchKey)}
        catch(error){
          if((error as Error)?.message==="access")problem="Plan unavailable. Check the purchase or choose a smaller free batch.";
          if((error as Error)?.message==="monthly")problem="Not enough monthly cleanups for this batch. Choose fewer photos or use the free export.";
          await refresh();
          throw error;
        }
        if(current!==generation.current)return;
        setAccess(old=>old.ref===access.ref?{...old,remaining}:old);
        remember(results.length,batchKey);
        setPackages(packed);
      }
      urls.current=[...results,...packed].map(r=>r.url);
      completed=true;setExports(results);setClean(results[active]);setRescan(results[active].after);
      setStage("done");setStatus(t.statusDone);
    } catch {
      if(current!==generation.current)return;
      setStage("audited");setStatus(t.auditFailed);setError({message:problem||t.rescanFailed,retryable:true});
    } finally {
      if(!completed)for(const copy of [...results,...packed])URL.revokeObjectURL(copy.url);
    }
  }, [audit,active,items,stage,t,access,premium,batchKey,refresh,canUseBasic,recent,saveKey]);

  const state = stage === "error" ? "error" : stage === "working" || stage === "working-export" ? "working" : stage === "done" ? "success" : stage === "audited" ? "result" : "idle";
  const errorCode = error ? (error.message.includes("too large") ? "too_large" : error.message === t.errorUnsupported ? "unsupported_format" : "corrupt") : undefined;

  const fieldList = useMemo(() => audit?.fields ?? [], [audit]);

  return (
    <div
      data-capability="image-metadata-audit-clean"
      data-operation="file-transform"
      data-state={state}
      data-error={errorCode}
      className="rm-workbench"
    >
      <ToolFrame
        id="audit-tool"
        label={t.toolHeading}
        state={state as "idle" | "working" | "success" | "result" | "error"}
        error={errorCode}
        input={
          <div className="rm-inputcol">
            <Dropzone
              over={over}
              file={
                <input
                  ref={fileRef}
                  type="file"
                  name="photos"
                  multiple
                  data-tool-input="photos"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label={t.dropLabel}
                  onChange={(event) => {
                    onFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              }
              choose={t.dropLabel}
            >
              <div
                className="rm-dropinner"
                onClick={() => fileRef.current?.click()}
                onDragOver={(event) => { event.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={onDrop}
              >
                <svg className="rm-dropicon" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <circle cx="9" cy="10" r="1.6" />
                  <path d="M5 17l4.5-4.5L13 16l3-3 3 4" />
                </svg>
                <p className="rm-droptext">{fileName ? fileName : t.dropHint}</p>
                {fileName ? <p className="rm-dropmeta">{audit ? `${audit.format} · ${audit.width ?? "?"} × ${audit.height ?? "?"} · ${fmtBytes(audit.sizeBytes)}` : ""}</p> : null}
                <button type="button" className="rm-quiet rm-sample" onClick={(event) => { event.stopPropagation(); void useSample(); }}>{t.sampleButton}</button>
              </div>
            </Dropzone>
            <p className="rm-localnote">{t.localNote} Choose up to {access.limit} photos, {access.mb} MB each.</p>
            {access.unavailable?<p role="status">Your plan couldn’t be checked. Small batches still work. <button type="button" className="rm-quiet" onClick={()=>void refresh()}>Check again</button></p>:null}
            {paid?<section className="rm-archive" aria-label="Plan and local settings" style={{minWidth:0,overflowWrap:"anywhere",display:"grid",gap:"0.5rem",marginBlock:"0.75rem"}}>
              <strong>{access.tier==="studio"?"Studio":"Pro"} · {access.remaining} of {access.limit} monthly cleanups left</strong>
              <span>ZIP files include a before and after report. Photos stay here. We verify your allowance using the count, batch ID and receipt reference.</span>
              {items.length>0&&stage==="audited"?<>
                {canUseBasic&&!demo?<label>
                  <input type="checkbox" checked={useExtras} onChange={e=>{setUseExtras(e.target.checked);setError(null)}}/> Include ZIP and report
                </label>:null}
                <span>{demo?"Trying a sample never uses your paid quota.":premium?"This export uses "+items.length+(items.length===1?" cleanup.":" cleanups."):"Download individual copies without using your paid quota."}</span>
                <details><summary>Cleaning presets on this device</summary>
                  <p>Save the selected field names for similar photos. Field values and photos are never saved.</p>
                  <label>Preset name <input type="text" value={presetName} style={{minWidth:0,maxWidth:"100%"}} onChange={e=>setPresetName(e.target.value)} maxLength={48}/></label>{" "}
                  <button type="button" className="rm-quiet" onClick={savePreset}>Save preset</button>
                  {saved.map(p=><div key={p.name}>{p.name}{" "}
                    <button type="button" className="rm-quiet" onClick={()=>applyPreset(p)}>Apply to batch</button>{" "}
                    <button type="button" className="rm-quiet" onClick={()=>savePresets(saved.filter(x=>x.name!==p.name))}>Delete</button>
                  </div>)}
                </details>
              </>:null}
              {access.tier==="studio"&&recent.length>0?<details>
                <summary>Recent batches on this device</summary>
                <ul>{recent.map(r=><li key={r.key}>{new Date(r.at).toLocaleDateString()} · {r.count} {r.count===1?"photo":"photos"}</li>)}</ul>
                <button type="button" className="rm-quiet" onClick={()=>{try{localStorage.removeItem(saveKey+"-recent");setRecent([])}catch{setNotice("Could not clear local history.")}}}>Clear history</button>
              </details>:null}
              {notice?<p role="status">{notice}</p>:null}
            </section>:null}
            {items.length>1?<div className="rm-queue" role="group" aria-label="Review each photo">
              <label className="rm-queue-select">
                Photo
                <select value={active} disabled={stage==="working-export"} onChange={(e)=>showEntry(Number(e.target.value))}>
                  {items.map((item,i)=><option key={i} value={i}>{i+1}. {item.file.name} · {removalPlan(item.result,item.choices).removed.length} selected</option>)}
                </select>
              </label>
            </div>:null}
          </div>
        }
        result={
          <div className="rm-resultcol" data-tool-output>
            <p className="rm-status" role="status" aria-live="polite">{status}</p>
            {stage === "idle" && !error ? <p className="rm-empty">{t.auditEmpty}</p> : null}
            {error ? (
              <div className="rm-error" role="alert">
                <p>{error.message}</p>
                <button type="button" className="rm-quiet" onClick={audit ? exportClean : reset}>{t.retry}</button>
              </div>
            ) : null}
            {audit ? (
              <div className="rm-audit" role="region" aria-label={t.auditTitle}>
                {audit.emptySources.length>0?<p className="rm-localnote">No fields detected in {audit.emptySources.join(", ")}.</p>:null}
                {fieldList.length ? (
                  <>
                  <ul className="rm-choices">
                    {fieldList.map(field => {
                      const locked = protectedField(field);
                      const blocked = sharedFields.includes(field);
                      if (locked || blocked) return null;
                      return (
                        <li key={field.id}>
                          <label>
                            <input type="checkbox" checked={selected.has(field.id)}
                              disabled={stage === "working-export"}
                              onChange={() => toggle(field.id, locked)}
                              aria-label={formatMessage(t.fieldChoice, { action: t.chooseClean, source: field.source, name: field.name })} />
                            <span className="rm-key">
                              <strong>{field.name}</strong>
                              <span>{field.source}</span>
                            </span>
                            <span className="rm-value">{field.value}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  {(() => {
                    const fixed = fieldList.filter(f => protectedField(f) || sharedFields.includes(f));
                    if (!fixed.length) return null;
                    return (
                      <details className="rm-fixed-fold">
                        <summary>Protected fields kept ({fixed.length})</summary>
                        <ul>
                          {fixed.map(field => (
                            <li key={"fixed-" + field.id} className="rm-fixed">
                              <span className="rm-key">
                                <strong>{field.name}</strong>
                                <span>{field.source} · kept</span>
                              </span>
                              <span className="rm-value">{field.value}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    );
                  })()}
                  </>
                ) : <button type="button" className="rm-quiet" onClick={reset}>{t.startOver}</button>}
                {fieldList.some(f => f.provenance) ? <p className="rm-warn">{t.c2paWarning}</p> : null}
                {plan && fieldList.length > 0 ? (
                  <div className="rm-advice" aria-live="polite">
                    {sharedFields.map(field => {
                      const peer = plan.kept.find(f => f.id !== field.id && !selected.has(f.id) &&
                        f.carriers.some(c => field.carriers.includes(c)));
                      return <p key={field.id} className="rm-share">{formatMessage(t.sharedField, {
                        source: field.source, name: field.name, peer: peer?.name ?? t.otherField })}</p>;
                    })}
                    {stage !== "done" ? <p>{formatMessage(t.planCounts, {
                      removed: plan.removed.length, kept: plan.kept.length })}</p> : null}
                  </div>
                ) : null}
                {stage === "audited" ? (
                  <PrimaryAction onClick={exportClean}
                    disabled={items.some(e=>e.result.fields.length>0 && !removalPlan(e.result,e.choices).removed.length && e.choices.size>0) ||
                      (items.length===1 && fieldList.length>0 && !plan?.removed.length)}>
                    {items.length>1?"Review and export "+items.length+" copies":fieldList.length?t.exportButton:"Save a checked copy"}
                  </PrimaryAction>
                ) : null}
              </div>
            ) : null}
            {clean ? (
              <div className="rm-after">
                  {packages.map((bundle,i)=><p key={bundle.url}><a className="rm-download" href={bundle.url} download={bundle.name}>
                    Download ZIP{packages.length>1?" "+(i+1):""} · {bundle.copies} {bundle.copies===1?"copy":"copies"} and report
                  </a></p>)}
                {exports.length>1?<div className="rm-queue"><p>All {exports.length} copies passed the rescan. Select a photo to review its fields.</p>
                  {exports.map((copy,i)=>i===active?null:<a key={i} href={copy.url} download={copy.name}>{i+1}. {copy.name} · {copy.removed.length} removed · {copy.kept.length} kept</a>)}
                </div>:null}
                <p className="rm-afterhead">
                  <a
                    ref={downloadRef}
                    className="rm-download"
                    href={clean.url}
                    download={clean.name}
                  >
                    {t.download}
                  </a>
                  <span className="rm-filename">{clean.name}</span>
                </p>
                {rescan ? (
                  <>
                    <p className="rm-resolution">Rescan complete. {formatMessage(t.rescanCounts, {
                      removed: clean.removed.length, kept: rescan.fields.length })}</p>
                    {clean.width && clean.height ? <p>{formatMessage(t.sameSize, {width: clean.width, height: clean.height})}</p> : null}
                    <ul className="rm-review">
                      {clean.removed.map(f => <li key={"removed-" + f.id}>{t.removedLabel} · {f.source} · {f.name}</li>)}
                      {rescan.fields.map(f => <li key={"kept-" + f.id}>{t.keptLabel} · {f.source} · {f.name} — {f.value}</li>)}
                    </ul>
                  </>
                ) : null}
                <button type="button" className="rm-quiet" onClick={reset}>{t.startOver}</button>
              </div>
            ) : null}
          </div>
        }
      >
        <Fields className="rm-progress">
          {stage === "working" || stage === "working-export" ? (
            <Field label={stage === "working" ? t.progressRead : t.progressClean}>
              <progress role="progressbar" aria-label={stage === "working" ? t.progressRead : t.progressClean} />
            </Field>
          ) : null}
        </Fields>
      </ToolFrame>
    </div>
  );
}

function cleanName(name: string, format: Audit["format"]): string {
  const stem = name.replace(/\.[^.]+$/, "");
  const ext = format === "JPEG" ? "jpg" : format === "PNG" ? "png" : "webp";
  return `${stem}-clean.${ext}`;
}
