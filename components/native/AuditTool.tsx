"use client";

// The audit-and-clean workbench. All parsing, cleaning, export and rescan run
// in the browser on the visitor's own file (components/native/photoMeta.ts);
// nothing here touches the network.

import { useCallback, useMemo, useRef, useState } from "react";
import {
  MAX_FILE_BYTES,
  MetaError,
  auditFile,
  buildTaggedSample,
  cleanFile,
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
  const [clean, setClean] = useState<{ removed: MetaField[]; kept: MetaField[]; blob: Blob; name: string; width?: number; height?: number } | null>(null);
  const [rescan, setRescan] = useState<Audit | null>(null);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [over, setOver] = useState(false);
  const [fileName, setFileName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const downloadRef = useRef<HTMLAnchorElement>(null);

  const reset = useCallback(() => {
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
      setAudit(result);
      setBytes(new Uint8Array(await file.arrayBuffer()));
      setSelected(new Set(result.fields.filter((f) => !(f.attribution || f.provenance)).map((f) => f.id)));
      setStage("audited");
      setStatus(t.statusAudited);
    } catch (err) {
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
    if (locked) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const exportClean = useCallback(() => {
    if (!audit || !bytes) return;
    setStage("working-export");
    setStatus(t.statusCleaning);
    try {
      const result = cleanFile(bytes, audit, selected);
      const blob = new Blob([result.bytes as unknown as BlobPart], { type: audit.type });
      setClean({
        removed: result.removed,
        kept: result.kept,
        blob,
        name: cleanName(audit.name, audit.format),
        width: audit.width,
        height: audit.height,
      });
      setStatus(t.statusCleaned);
      // Rescan: re-read the exported bytes through the same audit.
      const rescanned = new File([blob], cleanName(audit.name, audit.format), { type: audit.type });
      void auditFile(rescanned).then((after) => {
        setRescan(after);
        setStage("done");
        setStatus(t.statusDone);
      }).catch(() => {
        setRescan(null);
        setStage("done");
        setStatus(t.statusDone);
      });
      // Offer the download; the browser keeps the blob alive on the anchor.
      requestAnimationFrame(() => downloadRef.current?.click());
    } catch {
      setStage("audited");
      setError({ message: t.errorRead, retryable: true });
    }
  }, [audit, bytes, selected, t]);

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
                <table className="rm-table">
                  <caption className="rm-visuallyhidden">{t.auditTitle}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t.chooseClean}</th>
                      <th scope="col">{t.fieldSource}</th>
                      <th scope="col">{t.fieldName}</th>
                      <th scope="col">{t.fieldValue}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.emptySources.map((source) => (
                      <tr key={`empty-${source}`} className="rm-row-empty">
                        <td aria-label={t.clean} />
                        <td>{source}</td>
                        <td colSpan={2}>{t.clean}</td>
                      </tr>
                    ))}
                    {fieldList.map((field) => {
                      const locked = Boolean(field.attribution || field.provenance);
                      const checked = selected.has(field.id);
                      return (
                        <tr key={field.id}>
                          <td>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={locked}
                              onChange={() => toggle(field.id, locked)}
                              aria-label={`${t.chooseClean}: ${field.name}`}
                            />
                          </td>
                          <td>{field.source}</td>
                          <td>{field.name}</td>
                          <td className={field.basis === "unknown" ? "rm-unknown" : undefined}>{field.value}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {fieldList.some((f) => f.provenance) ? <p className="rm-warn">{t.c2paWarning}</p> : null}
                {fieldList.some((f) => f.attribution && selected.has(f.id)) ? <p className="rm-warn">{t.attributionWarning}</p> : null}
                {stage === "audited" ? (
                  <PrimaryAction onClick={exportClean} disabled={false}>
                    {t.exportButton}
                  </PrimaryAction>
                ) : null}
              </div>
            ) : null}
            {clean ? (
              <div className="rm-after">
                <p className="rm-afterhead">
                  {t.download}:{" "}
                  <a
                    ref={downloadRef}
                    className="rm-download"
                    href={URL.createObjectURL(clean.blob)}
                    download={clean.name}
                  >
                    {clean.name}
                  </a>
                </p>
                <p className="rm-resolution">
                  {rescan
                    ? formatMessage(t.rescanDone, { width: String(clean.width ?? "?"), height: String(clean.height ?? "?") })
                    : t.rescanWorking}
                </p>
                <dl className="rm-removed">
                  <dt>{clean.removed.length ? formatMessage(t.removedCount, { count: clean.removed.length }) : t.nothingRemoved}</dt>
                  <dd>
                    <ul>
                      {clean.removed.map((field) => <li key={field.id}>{t.removedLabel} — {field.source}: {field.name}</li>)}
                      {clean.kept.map((field) => <li key={field.id}>{t.keptLabel} — {field.source}: {field.name}</li>)}
                    </ul>
                  </dd>
                </dl>
                {rescan ? (
                  <table className="rm-table rm-table-after">
                    <thead>
                      <tr>
                        <th scope="col">{t.fieldSource}</th>
                        <th scope="col">{t.fieldName}</th>
                        <th scope="col">{t.fieldValue}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rescan.emptySources.map((source) => (
                        <tr key={`after-empty-${source}`} className="rm-row-empty">
                          <td>{source}</td>
                          <td colSpan={2}>{t.clean}</td>
                        </tr>
                      ))}
                      {rescan.fields.map((field) => (
                        <tr key={field.id}>
                          <td>{field.source}</td>
                          <td>{field.name}</td>
                          <td>{t.keptLabel} — {field.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
