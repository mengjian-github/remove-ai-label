import type { ReactNode } from "react";
import Link from "next/link";
import { Section, Points, inline } from "@/components/Layout";
import { PageClosing, type SectionAction } from "./SectionParts";
import type { PageContent } from "@/lib/content";

/**
 * The metadata-privacy guide: every approved section of
 * content/guides-metadata-privacy.json in order, in the site's own section
 * family. A markdown table the copy wrote inside a section's body renders as
 * the site's real table (`.ss-scroll` > `.rm-table`), not as raw pipes.
 */
export default function GuidesMetadataPrivacyPage({
  copy,
}: {
  copy: PageContent;
  activePath: string;
}) {
  const ctas = (copy as { ctas?: SectionAction[] }).ctas ?? [];
  const cta: SectionAction = ctas[0] ?? { label: "Inspect and clean a photo", href: "/" };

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

      <PageClosing title="Next: make the change" action={cta} />
      <Section
        id="related-privacy"
        title="How your data is handled"
        lead={
          <>
            Cleaning runs locally in your browser, so your photo never leaves your device. See the{" "}
            <Link href="/privacy/">privacy policy</Link> for how the site handles images and telemetry.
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
