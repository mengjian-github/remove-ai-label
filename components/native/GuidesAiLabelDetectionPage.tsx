import type { ReactNode } from "react";
import Link from "next/link";
import { Closing, Section, Points, inline } from "@/components/Layout";
import { CopyAction, PageFaq, type SectionAction } from "./SectionParts";
import type { PageContent } from "@/lib/content";

/**
 * The AI label detection guide: every approved section of
 * content/guides-ai-label-detection.json in order, in the site's own section
 * family, like the metadata-privacy guide. A markdown table the copy wrote
 * inside a section's body renders as the site's real table, not as raw pipes.
 */
export default function GuidesAiLabelDetectionPage({
  copy,
}: {
  copy: PageContent;
  activePath: string;
}) {
  const ctas = (copy as { ctas?: SectionAction[] }).ctas ?? [];
  const cta: SectionAction = ctas[0] ?? { label: "Check a photo locally", href: "/" };
  const faq = (copy as { faq?: Array<{ question: string; answer: string }> }).faq ?? [];

  return (
    <>
      <Section id="guide-head" level={1} title={copy.h1} lead={copy.heroText} />

      {(copy.sections ?? []).map((section) => (
        <Section
          key={section.id}
          id={section.id}
          title={section.title}
          lead={<SectionBody body={section.body ?? ""} />}
        >
          {section.items?.length ? (
            <Points
              items={section.items.map((item) =>
                typeof item === "string"
                  ? { title: "", text: item }
                  : { title: item.title ?? "", text: item.body ?? "" },
              )}
            />
          ) : null}
        </Section>
      ))}

      <Closing id="guide-next" title="Next: check your own photos" action={<CopyAction action={cta} />} />

      {faq.length ? <PageFaq faq={faq} /> : null}

      <Section
        id="related-guides"
        title="Related pages"
        lead={
          <>
            For what to remove for privacy — location, device and contact fields — and a method
            you can record, see the{" "}
            <Link href="/guides/metadata-privacy/">metadata privacy guide</Link>. For many photos
            in one reviewed pass, use the{" "}
            <Link href="/batch-ai-label-cleaner/">batch AI label cleaner</Link>. If a real photo
            was flagged as AI and you need to tell a file label from a platform notice, see{" "}
            <Link href="/guides/false-ai-labels/">false AI labels on real photos</Link>.
          </>
        }
      />
    </>
  );
}

type Block = { kind: "p" | "table"; text: string };

/** Split a section body into prose paragraphs and markdown-table blocks. */
function blocks(body: string): Block[] {
  return body
    .split(/\n{2,}/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ kind: text.startsWith("|") ? "table" : "p", text }) as Block);
}

/** One section body: paragraphs with live links, tables as the site's table. */
function SectionBody({ body }: { body: string }) {
  return (
    <>
      {blocks(body).map((block, index) =>
        block.kind === "p" ? (
          <p key={index}>{inline(block.text)}</p>
        ) : (
          <BodyTable key={index} markdown={block.text} />
        ),
      )}
    </>
  );
}

/** The site's real table for a markdown table the copy wrote in its body. */
function BodyTable({ markdown }: { markdown: string }): ReactNode {
  const lines = markdown.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("|"));
  const rows = lines
    .filter((line) => !/^\|[\s:|-]+\|?$/.test(line.replace(/\s/g, "")))
    .map((line) =>
      line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim()),
    );
  if (rows.length < 2) return <p>{inline(markdown)}</p>;
  const [head, ...body] = rows;
  return (
    <div className="ss-scroll">
      <table className="rm-table">
        <thead>
          <tr>
            {head.map((column, index) => (
              <th key={index} scope="col">
                {inline(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) =>
                cellIndex === 0 ? (
                  <th key={cellIndex} scope="row">
                    {inline(cell)}
                  </th>
                ) : (
                  <td key={cellIndex}>{inline(cell)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
