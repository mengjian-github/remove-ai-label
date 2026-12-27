"use client";

/**
 * The homepage worked example: it runs the page's own engine on the page's own
 * tagged sample, and every number it shows comes from that run — nothing here
 * is hard-coded copy. The visitor can untick and re-export, exactly like in the
 * main tool above.
 */

import { useCallback, useState } from "react";
import { Section } from "@/components/Layout";
import {
  auditFile,
  buildTaggedSample,
  cleanFile,
  fmtBytes,
  protectedField,
  type Audit,
  type MetaField,
} from "./photoMeta";

type Run = {
  audit: Audit;
  file: File;
  summary: { removed: MetaField[]; kept: MetaField[]; notes: string[] } | null;
  after: Audit | null;
  afterSize: number;
};

export default function WorkedExample() {
  const [run, setRun] = useState<Run | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const file = await buildTaggedSample();
      const audit = await auditFile(file);
      // The main tool's default: every removable field is ticked; protected fields are not.
      const plan = cleanFile(new Uint8Array(await file.arrayBuffer()), audit, new Set(audit.fields.map((f) => f.id)));
      setSelected(new Set(plan.removed.map((f) => f.id)));
      setRun({ audit, file, summary: null, after: null, afterSize: 0 });
    } catch {
      setError("The sample could not be read in this browser. Reload the page and try again — or run the tool above on your own photo.");
    } finally {
      setBusy(false);
    }
  }, []);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const exportClean = useCallback(async () => {
    if (!run) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = new Uint8Array(await run.file.arrayBuffer());
      const result = cleanFile(bytes, run.audit, selected);
      const blob = new Blob([result.bytes as unknown as BlobPart], { type: run.file.type });
      const file = new File([blob], "tagged-demo-cleaned.png", { type: run.file.type });
      const after = await auditFile(file);
      setRun({ ...run, summary: { removed: result.removed, kept: result.kept, notes: result.notes }, after, afterSize: file.size });
    } catch {
      setError("The export failed in this browser. Reload the page and run the audit again.");
    } finally {
      setBusy(false);
    }
  }, [run, selected]);

  const audit = run?.audit ?? null;

  return (
    <Section
      id="worked-example"
      title="Worked example: from the tagged sample to a verified re-scan"
      lead="This runs the same engine as the tool above on the built-in tagged sample — a PNG carrying the kind of AI tags generative editors write. Every field, byte count and re-scan result below comes from the live run, and you can change the ticked fields yourself before exporting."
    >
      {!audit ? (
        <p className="rm-we-step">
          <button type="button" className="ss-primary" onClick={start} disabled={busy}>
            {busy ? "Running the audit…" : "Run the audit on the tagged sample"}
          </button>
        </p>
      ) : (
        <div className="rm-we">
          <ol className="rm-we-steps">
            <li>
              <p className="rm-we-heading">1 · Audit — the audit lists what the sample carries</p>
              <p>
                {run?.audit.name} · {run?.audit.format} · {fmtBytes(run?.audit.sizeBytes ?? 0)} ·{" "}
                {audit.fields.length} field{audit.fields.length === 1 ? "" : "s"} found.
              </p>
              <div className="ss-scroll">
                <table className="rm-table">
                  <caption>Before export — every field the audit found in the sample</caption>
                  <thead>
                    <tr>
                      <th scope="col">Keep?</th>
                      <th scope="col">Source</th>
                      <th scope="col">Field</th>
                      <th scope="col">Value the audit read</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.fields.map((field) => {
                      const isProtected = protectedField(field);
                      const ticked = selected.has(field.id);
                      return (
                        <tr key={field.id}>
                          <td>
                            {isProtected ? (
                              <span className="rm-we-kept">kept</span>
                            ) : (
                              <label className="rm-we-check">
                                <input type="checkbox" checked={ticked} onChange={() => toggle(field.id)} />
                                {ticked ? "remove" : "keep"}
                              </label>
                            )}
                          </td>
                          <td>{field.source}</td>
                          <td>{field.name}</td>
                          <td>{field.value}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="rm-note">
                The sample&apos;s XMP record and its EXIF copyright carry credit — the audit marks them attribution fields and
                keeps them whatever you tick. That is the tool&apos;s real default, not a staged demo.
              </p>
            </li>
            <li>
              <p className="rm-we-heading">2 · Choose — untick anything you would rather keep</p>
              <p>
                {selected.size} of {audit.fields.length} fields ticked for removal. Like in the main tool, a field that shares
                its metadata block with a field you are keeping cannot be removed alone — the export keeps it and says so.
              </p>
              <p className="rm-we-step">
                <button type="button" className="ss-primary" onClick={exportClean} disabled={busy}>
                  {busy ? "Exporting…" : "Export a cleaned copy and re-scan it"}
                </button>
              </p>
            </li>
            {run?.summary && run.after ? (
              <li>
                <p className="rm-we-heading">3 · Export and re-scan — the proof on the exported bytes</p>
                <div className="ss-scroll">
                  <table className="rm-table">
                    <caption>Paired before/after — same engine, same fields, the exported file</caption>
                    <thead>
                      <tr>
                        <th scope="col">Before export</th>
                        <th scope="col">After export (re-scanned)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row">Fields</th>
                        <td>
                          {audit.fields.length} → {run.after.fields.length}
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">File size</th>
                        <td>
                          {fmtBytes(audit.sizeBytes)} → {fmtBytes(run.afterSize)}
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">Removed</th>
                        <td>
                          {run.summary.removed.length
                            ? run.summary.removed.map((f) => `${f.source} ${f.name}`).join("; ")
                            : "nothing — every ticked field shared its block with a kept field"}
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">Kept</th>
                        <td>
                          {run.summary.kept.length
                            ? run.summary.kept.map((f) => `${f.source} ${f.name}`).join("; ")
                            : "none"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {run.summary.notes.length ? (
                  <ul className="rm-quiet-list">
                    {run.summary.notes.map((note, index) => (
                      <li key={index}>{note}</li>
                    ))}
                  </ul>
                ) : null}
                <p className="rm-note">
                  Limitations the run makes visible: a ticked field that shares a metadata block with kept attribution stays
                  put (the EXIF block holds both Software and Copyright, so EXIF Software only leaves if the whole block goes,
                  and the tool will not strip your credit); empty sources such as IPTC and C2PA are reported as empty, not
                  invented. Troubleshooting: if a field survives an export, it is either protected (attribution, provenance,
                  colour profile) or shares a block with a protected field — the notes above name which.
                </p>
                <p>
                  Now run the same four steps on your own photo in the tool above: <a href="#tool">audit, choose fields, export, and re-scan</a> — check AI labels, tick the fields you want gone, export a new file, and re-scan the bytes you will publish.
                </p>
              </li>
            ) : null}
          </ol>
        </div>
      )}
      {error ? (
        <p className="rm-note" role="alert">
          {error}
        </p>
      ) : null}
    </Section>
  );
}
