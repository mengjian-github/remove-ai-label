"use client";

import { Section, inline } from "@/components/Layout";
import { CopySection, PageClosing, PageFaq } from "./SectionParts";
import { resolveHref, type PageContent } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";
import { MAX_FILE_BYTES, fmtBytes } from "./photoMeta";
import AuditTool from "./AuditTool";
import WorkedExample from "./WorkedExample";

const t = uiStringsFor("en");
const maxLabel = fmtBytes(MAX_FILE_BYTES);

export default function HomePage({ copy }: { copy: PageContent }) {
  const sections = copy.sections ?? [];

  return (
    <>
      <section className="rm-hero">
        <div className="rm-hero-text">
          <h1>{copy.h1}</h1>
          {copy.heroHint ? <p className="rm-hero-hint">{String(copy.heroHint)}</p> : null}
          <p className="rm-hero-lead">{inline(copy.heroText)}</p>
          <ul className="rm-points">
            {(copy.points ?? []).map((point) => (
              <li key={point.title}>
                <strong>{point.title}</strong>
                <span>{point.body}</span>
              </li>
            ))}
          </ul>
        </div>
        <div id="tool" className="rm-tool-card" data-primary-tool="photo-clean">
          <AuditTool t={t} maxLabel={maxLabel} />
        </div>
      </section>

      {sections.map((section) =>
        section.id === "worked-example" ? (
          <WorkedExample key={section.id} />
        ) : section.id === "features" ? (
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
              {(section.items ?? []).map((item, index) => (
                <li key={index}>{typeof item === "string" ? item : (item.body ?? item.title ?? "")}</li>
              ))}
            </ol>
            <p>
              To go deeper on where each tag is stored, read the{" "}
              <a href={resolveHref("/guides/ai-label-detection/")} className="rm-link">
                AI label detection guide
              </a>
              .
            </p>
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
        ) : section.id === "faq" && copy.faq?.length ? (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            <PageFaq faq={copy.faq} />
          </Section>
        ) : section.id === "privacy" ? (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            <p>
              {section.action ? (
                <a href={resolveHref(section.action.href)} className="rm-link">
                  {section.action.label}
                </a>
              ) : null}
            </p>
          </Section>
        ) : (
          <CopySection key={section.id} section={section} />
        )
      )}

      <PageClosing
        title="Convinced? Start on a tagged sample."
        action={{ label: "Try a tagged sample", href: "#tool" }}
      />
    </>
  );
}
