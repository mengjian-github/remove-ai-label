import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import {
  Cards,
  Closing,
  Faq,
  Points,
  Section,
  inline,
} from "@/components/Layout";
import { resolveHref, type PageSection } from "@/lib/content";

export type SectionAction = { label: string; href: string; primary?: boolean };

/** One table cell: a plain string, or a link or emphasis the copy wrote inside it. */
type CellNode = React.ReactNode;

/** One table cell's content, keeping whatever the copy wrote inside it (a link, a strong, a line break). */
function cellContent(value: CellNode): CellNode {
  if (value == null || value === "") return null;
  if (typeof value === "string" || typeof value === "number") return value;
  if (Array.isArray(value)) return value.map((part, index) => <Fragment key={index}>{cellContent(part)}</Fragment>);
  return value;
}

type Item = { title: string; body: string };
type AnySection = PageSection & {
  steps?: Array<Item>;
  bullets?: Array<string>;
  table?: {
    caption?: string;
    columns: string[];
    rows: Array<{ cells?: Array<CellNode> }>;
    note?: string;
  };
  points?: Array<Item>;
  cards?: Array<Item>;
  action?: SectionAction;
};

/**
 * One action from the approved copy, rendered as the site's own button.
 * A link opens its target; `action: "checkout"` has nothing to buy on a
 * free-first launch, so it is a link to the free tool instead — never a
 * checkout control.
 */
export function CopyAction({ action, label }: { action: SectionAction; label?: string }) {
  const text = label ?? action.label;
  if (action.href) {
    const href = resolveHref(action.href);
    const external = /^https?:\/\//i.test(href);
    return (
      <Link prefetch={false} className="ss-primary" href={href} rel={external ? "noreferrer" : undefined}>
        {text}
      </Link>
    );
  }
  return (
    <Link prefetch={false} className="ss-primary" href="/">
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
export function CopySection({ section: raw }: { section: PageSection | AnySection }) {
  const section = raw as AnySection;
  const items: Item[] | undefined =
    section.items?.map((item) =>
      typeof item === "string" ? { title: "", body: item } : { title: item.title ?? "", body: item.body ?? "" },
    );
  const steps: Item[] | undefined =
    section.steps?.map((item) =>
      typeof item === "string" ? { title: "", body: item } : { title: item.title ?? "", body: item.body ?? "" },
    );
  const list = items ?? steps;
  const plainList = list && list.every((item) => !item.title);
  const hasTable = Boolean(section.table);

  const longBody = Boolean(section.body && section.body.length > 280);
  return (
    <Section id={section.id} title={section.title} lead={longBody ? undefined : section.body}>
      {longBody ? (
        <div className="rm-prose">
          <p><CopyText>{section.body}</CopyText></p>
        </div>
      ) : null}
      {steps?.length ? (
        <ol className="rm-list-grid">
          {steps.map((item, index) => (
            <li className="rm-card" key={index}>
              {item.title ? <h3>{item.title}</h3> : null}
              <p><CopyText>{item.body}</CopyText></p>
            </li>
          ))}
        </ol>
      ) : null}
      {section.cards?.length ? (
        <div className="rm-list-grid">
          {section.cards.map((card, index) => (
            <div className="rm-card" key={index}>
              <h3>{card.title}</h3>
              <p>{card.body}</p>
            </div>
          ))}
        </div>
      ) : null}
      {section.points?.length ? (
        <Points
          items={section.points.map((point) => ({ title: point.title, text: point.body }))}
        />
      ) : null}
      {list?.length && !steps?.length ? (
        plainList ? (
          <ul className="rm-quiet-list">
            {list.map((item, index) => (
              <li key={index}>{inline(item.body)}</li>
            ))}
          </ul>
        ) : (
          <Points
            items={list.map((item) => ({ title: item.title, text: item.body }))}
          />
        )
      ) : null}
      {section.bullets?.length ? (
        <ul className="rm-quiet-list">
          {section.bullets.map((bullet, index) => (
            <li key={index}>{inline(typeof bullet === "string" ? bullet : (bullet.body ?? bullet.title ?? ""))}</li>
          ))}
        </ul>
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
                  {row.cells?.map((cell, cellIndex) => {
                    const content = cellContent(cell);
                    return cellIndex === 0 ? (
                      <th key={cellIndex} scope="row">
                        {content}
                      </th>
                    ) : (
                      <td key={cellIndex}>{content}</td>
                    );
                  })}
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
