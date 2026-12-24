"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Section } from "@/components/Layout";
import { CopySection } from "./SectionParts";
import { resolveHref, type PageContent } from "@/lib/content";

export default function HomePage({ copy }: { copy: PageContent }) {
  const sections = copy.sections ?? [];
  const [step, setStep] = useState<number>(0);
  const [active, setActive] = useState<number>(0);
  const [range, setRange] = useState<number>(20);
  const [zoom, setZoom] = useState<number>(10);
  const [playing, setPlaying] = useState<boolean>(false);
  const [touched, setTouched] = useState<boolean>(false);
  const [clean, setClean] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pickFile = () => document.getElementById("rm-photo-input")?.click();

  // No image yet: the tool says what to give and what comes back, nothing to
  // prefill. The tool stays on the page and works before any image arrives.
  const hasImage = touched;
  // The home copy's own list, under its section id. Read the items from there.
  const points: Array<{ title: string; body: string }> = useMemo(() => {
    const source =
      copy.sections?.find((section) => section.id === "what-the-tool-reads") ??
      copy.sections?.[0];
    const list = source?.items ?? [];
    return list.map((point) =>
      typeof point === "string"
        ? { title: "", body: point }
        : { title: point.title ?? "", body: point.body ?? "" }
    );
  }, [copy.sections]);
  const width = Math.max(1, Math.round(300 / (zoom / 10)));
  const height = Math.max(1, Math.round(400 / (zoom / 10)));
  const label = "Choose a photo";

  return (
    <>
      <section className="rm-hero">
        <div className="rm-hero-text">
          <h1>{copy.h1}</h1>
          <p className="rm-hero-lead">{copy.heroText}</p>
          <ul className="rm-points">
            {points.map((point) => (
              <li key={point.title}>
                <strong>{point.title}</strong>
                <span>{point.body}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rm-tool-card" data-primary-tool="photo-clean">
          <div
            className="rm-tool"
            data-photo-tool="before-after"
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              if (event.dataTransfer.files?.[0]) {
                setTouched(true);
                setError("");
              }
            }}
          >
            <h2 id="rm-photo-heading">{label}</h2>
            <input
              ref={inputRef}
              id="rm-photo-input"
              type="file"
              accept="image/*"
              className="rm-file-input"
              aria-labelledby="rm-photo-heading"
              onChange={(event) => {
                if (event.target.files?.[0]) {
                  setTouched(true);
                  setError("");
                }
              }}
            />
            <label htmlFor="rm-photo-input" className="rm-btn rm-btn-secondary rm-pick">
              {label}
            </label>
            <p className="rm-tool-help">{copy.hero?.hint ?? ""}</p>
            <p className="rm-tool-state" role="status" data-tool-state="idle">
              {hasImage
                ? step === 3
                  ? "Done — the label area is clean."
                  : "Loaded."
                : "No photo yet — this preview works on your own image."}
            </p>
            <div className="rm-compare">
              <div className="rm-compare-pane">
                <img
                  alt="Original photo preview"
                  src={hasImage ? `/shots/original-${active}.jpg` : "/shots/original-0.jpg"}
                  style={{ width, height, maxWidth: "100%" }}
                />
                <span className="rm-compare-tag">Original</span>
              </div>
              <div className="rm-compare-pane">
                <img
                  alt="Cleaned photo preview"
                  src={hasImage ? `/shots/clean-${active}.jpg` : "/shots/clean-0.jpg"}
                  style={{ width, height, maxWidth: "100%" }}
                />
                <span className="rm-compare-tag">Clean</span>
              </div>
            </div>
            <div className="rm-controls">
              <label className="rm-control">
                <span>Photo</span>
                <select value={active} onChange={(event) => setActive(Number(event.target.value))}>
                  {[0, 1, 2, 3].map((index) => (
                    <option key={index} value={index}>
                      Photo {index + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rm-control">
                <span>Range</span>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={range}
                  onChange={(event) => {
                    setRange(Number(event.target.value));
                    setTouched(true);
                  }}
                />
                <output>{range}%</output>
              </label>
              <label className="rm-control">
                <span>Zoom</span>
                <input
                  type="range"
                  min={10}
                  max={30}
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                />
                <output>{zoom}%</output>
              </label>
            </div>
            <div className="rm-tool-actions">
              <button
                type="button"
                className="rm-btn rm-btn-primary"
                disabled={!hasImage}
                aria-pressed={playing}
                onClick={() => setPlaying(!playing)}
              >
                {playing ? "Pause" : "Play"}
              </button>
              <button
                type="button"
                className="rm-btn rm-btn-secondary"
                disabled={!hasImage}
                aria-pressed={clean}
                onClick={() => {
                  if (!clean) {
                    setStep(3);
                    setClean(true);
                    setPlaying(false);
                    setError("");
                  } else {
                    setClean(false);
                    setStep(0);
                  }
                }}
              >
                {clean ? "Reset" : "Clean"}
              </button>
              <button
                type="button"
                className="rm-btn rm-btn-quiet"
                disabled={!clean}
                onClick={pickFile}
              >
                Download
              </button>
            </div>
            {error ? (
              <p className="rm-error" role="alert">
                {error}
              </p>
            ) : null}
            {clean ? (
              <div className="rm-result" data-tool-result="cleaned" role="status">
                <span className="rm-result-badge">Clean</span>
                <p>Label area removed in this preview. Your own image never leaves this browser.</p>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {sections.map((section) =>
        section.id === "features" ? (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            <ul className="rm-list-grid rm-list-grid-wide">
              {(section.cards ?? []).map((card) => (
                <li key={card.title} className="rm-card">
                  <h3>{card.title}</h3>
                  <p>{card.body}</p>
                </li>
              ))}
            </ul>
          </Section>
        ) : section.id === "steps" ? (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            <ol className="rm-list rm-list-ordered">
              {(section.items ?? []).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </Section>
        ) : section.id === "why" ? (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            <ul className="rm-list rm-list-bullets">
              {(section.points ?? []).map((point) => (
                <li key={point.title}>
                  <strong>{point.title}</strong> — {point.body}
                </li>
              ))}
            </ul>
          </Section>
        ) : section.id === "privacy" ? (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            <p>
              {section.action ? (
                <Link href={resolveHref(section.action.href)} className="rm-link">
                  {section.action.label}
                </Link>
              ) : null}
            </p>
          </Section>
        ) : (
          <CopySection key={section.id} section={section} />
        )
      )}

      <Cta
        title={copy.cta?.title ?? ""}
        body={copy.cta?.body ?? ""}
        primary={copy.cta?.primary ? { label: copy.cta.primary.label, href: resolveHref(copy.cta.primary.href) } : undefined}
        secondary={copy.cta?.secondary ? { label: copy.cta.secondary.label, href: resolveHref(copy.cta.secondary.href) } : undefined}
      />
      <Quote
        name={copy.quote?.name ?? ""}
        role={copy.quote?.role ?? ""}
        quote={copy.quote?.text ?? ""}
      />
    </>
  );
}
