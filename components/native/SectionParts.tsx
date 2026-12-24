import type { ReactNode } from "react";
import Link from "next/link";
import {
  Cards,
  Closing,
  Faq,
  Points,
  Section,
  inline,
} from "@/components/Layout";
import { resolveHref, type PageSection, type PageSectionItem } from "@/lib/content";

type Item = { title: string; body: string };
type SectionAction = PageSectionItem["action"];

/** Section items are written as plain strings or { title, body } objects. */
function toItem(raw: PageSectionItem | string): Item {
  return typeof raw === "string" ? { title: "", body: raw } : { title: raw.title ?? "", body: raw.body ?? "" };
}

/**
 * One action from the approved copy, rendered as the site's own button.
 * A link opens its target; `action: "checkout"` has nothing to buy on a
 * free-first launch, so it is a link to the free tool instead — never a
 * checkout control.
 */
export function CopyAction({ action, label }: { action: SectionAction; label?: string }) {
  const text = label ?? action.label ?? "";
  if (action.href) {
    const href = resolveHref(action.href);
    const external = /^https?:\/\//i.test(href);
    return (
      <Link className="ss-primary" href={href} rel={external ? "noreferrer" : undefined}>
        {text}
      </Link>
    );
  }
  return (
    <Link className="ss-primary" href="/">
      {text}
    </Link>
  );
}

/** The action row a section ends with. */
function SectionActionRow({ action }: { action: SectionAction }) {
  if (!action.label) return null;
  return (
    <p className="rm-action">
      <CopyAction action={action} />
    </p>
  );
}

/** The approved section itself: its frozen id, heading, body and any lists. */
export function CopySection({ section }: { section: PageSection }) {
  const items: Item[] | undefined = section.items?.map(toItem);
  const steps: Item[] | undefined = section.steps?.map(toItem);
  const list = items ?? steps;
  const plainList = list && list.every((item) => !item.title);
  const hasTable = Boolean(section.table);

  return (
    <Section id={section.id} title={section.title} lead={section.body}>
      {section.cards?.length ? (
        <Cards>
          {section.cards.map((card) => (
            <div key={card.title}>
              <h3>{card.title}</h3>
              <p>{card.body}</p>
            </div>
          ))}
        </Cards>
      ) : null}
      {section.points?.length ? (
        <Points items={section.points.map((point) => ({ title: point.title, body: point.body }))} />
      ) : null}
      {list?.length ? (
        plainList ? (
          <ul className="rm-quiet-list">
            {list.map((item, index) => (
              <li key={index}>{inline(item.body)}</li>
            ))}
          </ul>
        ) : (
          <Points items={list} />
        )
      ) : null}
      {hasTable && section.table ? (
        <div className="ss-scroll">
          <table className="rm-table">
            <caption className="rm-table-caption">{section.table.caption}</caption>
            <thead>
              <tr>
                {section.table.columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.table.rows.map((row, index) => (
                <tr key={index}>
                  {row.cells.map((rawCell, cellIndex) => {
                    const cell = typeof rawCell === "string" ? rawCell : (rawCell.title ?? "");
                    return
                    cellIndex === 0 ? (
                      <th key={cellIndex} scope="row">
                        {cell}
                      </th>
                    ) : (
                      <td key={cellIndex}>{cell}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {section.table.note ? (
            <p className="rm-note">{section.table.note}</p>
          ) : null}
        </div>
      ) : null}
      {section.action ? <SectionActionRow action={section.action} /> : null}
    </Section>
  );
}

/**
 * The page's own closing action from its approved copy: the last thing a
 * visitor reads, pointing at the page's own next step.
 */
export function PageClosing({
  title,
  action,
}: {
  title: string;
  action: SectionAction;
}) {
  return (
    <Closing
      id="next-step"
      title={title}
      action={<CopyAction action={action} />}
    />
  );
}

/** The page's approved FAQ, exactly as written. */
export function PageFaq({ faq }: { faq?: Array<{ question: string; answer: string }> }) {
  if (!faq?.length) return null;
  return (
    <Faq
      items={faq.map((entry) => ({
        question: entry.question,
        answer: entry.answer,
      }))}
    />
  );
}

/** One inline paragraph of approved copy (its markdown links stay links). */
export function CopyText({ children }: { children: ReactNode }) {
  return <>{inline(children)}</>;
}
