import type { ReactNode } from "react";
import Link from "next/link";
import { Section, Points, inline } from "@/components/Layout";
import { PageClosing, type SectionAction } from "./SectionParts";
import type { PageContent } from "@/lib/content";

/**
 * The batch AI label cleaner page: every approved section of
 * content/batch-ai-label-cleaner.json in order, in the same section family
 * as the metadata-privacy guide. A markdown table the copy wrote inside a
 * section's body renders as the site's real table (`.ss-scroll` > `.rm-table`).
 */
export default function BatchAiLabelCleanerPage({
  copy,
}: {
  copy: PageContent;
  activePath: string;
}) {
  const ctas = (copy as { ctas?: SectionAction[] }).ctas ?? [];
  const cta: SectionAction = ctas[0] ?? { label: "Open the cleaner", href: "/" };

  return (
    <>
      <Section id="batch-head" level={1} title={copy.h1} lead={copy.heroText} />

      {(copy.sections ?? []).map((section) => (
        <Section
          key={section.id}
          id={section.id}
          title={section.title}
          lead={<SectionBody body={section.body ?? ""} />}
        >
          {section.table ? (
            <div className="ss-scroll">
              <table className="rm-table">
                {section.table.caption ? <caption>{inline(section.table.caption)}</caption> : null}
                <thead>
                  <tr>
                    {section.table.columns.map((column, index) => (
                      <th key={index} scope="col">
                        {inline(column)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.table.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.cells.map((cell, cellIndex) =>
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
              {section.table.note ? (
                <p className="rm-note" style={{ marginTop: 12 }}>
                  {inline(section.table.note)}
                </p>
              ) : null}
            </div>
          ) : null}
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

      {copy.faq?.length ? (
        <Section id="batch-faq" title="Questions about the batch cleaner">
          <dl className="rm-faq-list">
            {copy.faq.map((item) => (
              <div key={item.question} className="rm-faq-item">
                <dt>{item.question}</dt>
                <dd>{inline(item.answer)}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : null}

      <PageClosing title="Open the batch cleaner" action={cta} />
      <Section
        id="related-single-photo"
        title="Cleaning one photo"
        lead={
          <>
            Working on a single image, or want the field-by-field reasoning behind each choice? The{" "}
            <Link href="/guides/metadata-privacy/">metadata and privacy guide</Link> walks through
            inspecting, selecting and rescanning one photo step by step.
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
