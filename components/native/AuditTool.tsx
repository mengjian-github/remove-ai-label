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
  const urls=useRef<string[]>([]);
  const discard=useCallback(()=>{
    for(const url of urls.current) URL.revokeObjectURL(url);
    urls.current=[];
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

  const runAudit = useCallback(async (files:File[])=>{
    const current=++generation.current;
    setItems([]);setActive(0);setSelected(new Set());setAudit(null);
    discard();setError(null);setFileName("");setStage("working");setStatus(t.statusReading);
    let at=0;
    try {
      if(files.length>10) throw Error("batch");
      const list:Entry[]=[];
      for (const file of files) {
        if(current!==generation.current)return;
        setFileName(file.name);
        if(files.length>1)setStatus("Reading photo "+(at+1)+" of "+files.length);
        const result=await auditFile(file);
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
      const message=files.length>10?"Choose up to 10 photos per batch. No files were changed.":
        code==="too-large"?"This photo is too large. "+formatMessage(t.errorTooLarge,{limit:maxLabel}):
        code==="unsupported"?t.errorUnsupported:t.errorRead;
      setError({message:files.length>1&&files.length<=10 ? "Photo "+(at+1)+". "+message:message,retryable:true});
      setStage("error");setStatus(t.auditFailed);
    }
  },[discard,t,maxLabel]);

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
    if(turn===generation.current)void runAudit([sample]);
  }, [runAudit]);

  const toggle = useCallback((id: string, locked: boolean) => {
    if (locked || stage === "working-export") return;
    discard();
    setError(null);
    setStage("audited");
    setStatus(t.statusAudited);
    const next=new Set(selected);
    if(next.has(id))next.delete(id);else next.add(id);
    setSelected(next);
    setItems(prev=>prev.map((entry,i)=>i===active?{...entry,choices:next}:entry));
  }, [stage, t,active,selected,discard]);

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
        const after=await auditFile(file);
        if(current!==generation.current)return;
        const summary=(fields:MetaField[])=>JSON.stringify(fields.map(f=>[f.source,f.name,f.value]));
        if(after.format!==before.format||after.width!==before.width||after.height!==before.height||
           summary(after.fields)!==summary(result.kept)) throw Error("rescan");
        results.push({after,removed:result.removed,kept:result.kept,url:URL.createObjectURL(file),name,width:after.width,height:after.height});
      }
      urls.current=results.map(r=>r.url);
      completed=true;setExports(results);setClean(results[active]);setRescan(results[active].after);
      setStage("done");setStatus(t.statusDone);
    } catch {
      if(current!==generation.current)return;
      setStage("audited");setStatus(t.auditFailed);setError({message:t.rescanFailed,retryable:true});
    } finally {
      if(!completed)for(const copy of results)URL.revokeObjectURL(copy.url);
    }
  }, [audit,active,items,stage,t]);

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
                <button type="button" className="rm-quiet rm-sample" onClick={() => void useSample()}>{t.sampleButton}</button>
              </div>
            </Dropzone>
            <p className="rm-localnote">{t.localNote} Choose up to 10 photos, 15 MB each.</p>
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
