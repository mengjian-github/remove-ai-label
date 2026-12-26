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
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [clean, setClean] = useState<{ removed: MetaField[]; kept: MetaField[]; url: string; name: string; width?: number; height?: number } | null>(null);
  const [rescan, setRescan] = useState<Audit | null>(null);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [over, setOver] = useState(false);
  const [fileName, setFileName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const downloadRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (!clean) return;
    const frame = requestAnimationFrame(() => downloadRef.current?.click());
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(clean.url);
    };
  }, [clean]);

  const reset = useCallback(() => {
    ++generation.current;
    setStage("idle");
    setStatus(t.statusIdle);
    setAudit(null);
    setBytes(null);
    setSelected(new Set());
    setClean(null);
    setRescan(null);
    setError(null);
    setFileName("");
  }, [t]);

  const runAudit = useCallback(async (file: File) => {
    const current = ++generation.current;
    setError(null);
    setClean(null);
    setRescan(null);
    setAudit(null);
    setBytes(null);
    setFileName(file.name);
    setStage("working");
    setStatus(t.statusReading);
    try {
      const result = await auditFile(file);
      const buffer = new Uint8Array(await file.arrayBuffer());
      if (generation.current !== current) return;
      setAudit(result);
      setBytes(buffer);
      const initial = removalPlan(result, new Set(result.fields.map(f => f.id)));
      setSelected(new Set(initial.removed.map(f => f.id)));
      setStage("audited");
      setStatus(result.fields.length ? t.statusAudited : t.noTags);
    } catch (err) {
      if (generation.current !== current) return;
      setStatus(t.auditFailed);
      const code = err instanceof MetaError ? err.code : "corrupt";
      setStage("error");
      setError({
        message:
          code === "unsupported" ? t.errorUnsupported
          : code === "too-large" ? formatMessage(t.errorTooLarge, { limit: maxLabel })
          : t.errorRead,
        retryable: true,
      });
    }
  }, [t, maxLabel]);

  const onFiles = useCallback((list: FileList | null) => {
    const file = list?.[0];
    if (file) void runAudit(file);
  }, [runAudit]);

  const onDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    setOver(false);
    onFiles(event.dataTransfer.files);
  }, [onFiles]);

  const useSample = useCallback(async () => {
    const sample = await buildTaggedSample();
    void runAudit(sample);
  }, [runAudit]);

  const toggle = useCallback((id: string, locked: boolean) => {
    if (locked || stage === "working-export") return;
    setClean(null);
    setRescan(null);
    setError(null);
    setStage("audited");
    setStatus(t.statusAudited);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, [stage, t]);

  const plan = useMemo(() => audit && removalPlan(audit, selected), [audit, selected]);
  const sharedFields = useMemo(() => {
    if (!audit || !plan) return [];
    const protectedBlocks = new Set(plan.kept.filter(protectedField).flatMap(f => f.carriers));
    return plan.kept.filter(f => !protectedField(f) &&
      (selected.has(f.id) || f.carriers.some(c => protectedBlocks.has(c))));
  }, [audit, plan, selected]);

  const exportClean = useCallback(async () => {
    if (!audit || !bytes || !plan?.removed.length || stage !== "audited") return;
    const current = ++generation.current;
    setStage("working-export");
    setStatus(t.statusCleaning);
    setError(null);
    try {
      const result = cleanFile(bytes, audit, selected);
      const name = cleanName(audit.name, audit.format);
      const type = audit.format === "JPEG" ? "image/jpeg" : audit.format === "PNG" ? "image/png" : "image/webp";
      const file = new File([result.bytes as BlobPart], name, { type });
      const after = await auditFile(file);
      if (current !== generation.current) return;
      // Offsets and field ids change when whole blocks are omitted.
      const summary = (fields: MetaField[]) => JSON.stringify(fields.map(f => [f.source, f.name, f.value]));
      if (after.format !== audit.format || after.width !== audit.width || after.height !== audit.height ||
          summary(after.fields) !== summary(result.kept)) throw new Error("rescan");
      setRescan(after);
      setClean({ removed: result.removed, kept: result.kept, url: URL.createObjectURL(file), name,
        width: after.width, height: after.height });
      setStage("done");
      setStatus(t.statusDone);
    } catch {
      if (current !== generation.current) return;
      setStage("audited");
      setStatus(t.auditFailed);
      setError({ message: t.rescanFailed, retryable: true });
    }
  }, [audit, bytes, selected, plan, stage, t]);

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
            <p className="rm-localnote">{t.localNote}</p>
          </div>
        }
        result={
          <div className="rm-resultcol" data-tool-output>
            <p className="rm-status" role="status" aria-live="polite">{status}</p>
            {stage === "idle" && !error ? <p className="rm-empty">{t.auditEmpty}</p> : null}
            {error ? (
              <div className="rm-error" role="alert">
                <p>{error.message}</p>
                <button type="button" className="rm-quiet" onClick={reset}>{t.retry}</button>
              </div>
            ) : null}
            {audit ? (
              <div className="rm-audit" role="region" aria-label={t.auditTitle}>
                {fieldList.length ? (
                  <ul className="rm-choices">
                    {fieldList.map(field => {
                      const locked = protectedField(field);
                      const blocked = sharedFields.includes(field);
                      const reason = field.provenance ? t.keepProvenance : field.attribution ? t.keepCredit : t.keep;
                      return (
                        <li key={field.id}>
                          <label>
                            <input type="checkbox" checked={selected.has(field.id)}
                              disabled={locked || stage === "working-export"}
                              onChange={() => toggle(field.id, locked)}
                              aria-label={formatMessage(t.fieldChoice, { action: locked ? reason : t.chooseClean, source: field.source, name: field.name })} />
                            <span className="rm-key">
                              <strong>{field.name}</strong>
                              <span>{field.source}{locked ? " · " + reason : blocked ? " · " + t.keep : ""}</span>
                            </span>
                            <span className="rm-value">{field.value}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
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
                {stage === "audited" && fieldList.length > 0 ? (
                  <PrimaryAction onClick={exportClean} disabled={!plan?.removed.length}>{t.exportButton}</PrimaryAction>
                ) : null}
              </div>
            ) : null}
            {clean ? (
              <div className="rm-after">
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
                    <p className="rm-resolution">{formatMessage(t.rescanCounts, {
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
