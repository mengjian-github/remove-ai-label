import Link from "next/link";
import { Section, Faq, Closing } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SupportCopy, FaqItem } from "@/lib/content";

type SupportSection = SupportCopy["sections"][number] & {
  items?: Array<string | { title?: string; body?: string }>;
};

export default function SupportPage({
  h1,
  heroText,
  sections,
  faq,
  activePath,
}: {
  h1: string;
  heroText: string;
  sections: SupportSection[];
  faq: FaqItem[];
  activePath: string;
}) {
  const t = uiStringsFor("en");
  return (
    <>
      <Section id="support-head" level={1} title={h1} lead={heroText} />

      {sections.map((section) => (
        <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
          {section.items?.length ? (
            <ul className="rm-quiet-list">
              {section.items.map((item, index) => {
                const title = typeof item === "string" ? "" : (item.title ?? "");
                const body = typeof item === "string" ? item : (item.body ?? "");
                return (
                  <li key={index}>
                    {title ? <strong>{title}</strong> : null}
                    {title && body ? " — " : null}
                    {body}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Section>
      ))}

      {faq.length ? (
        <Faq
          items={faq.map((entry) => ({ question: entry.question, answer: entry.answer }))}
        />
      ) : null}

      <Closing
        title={sections[sections.length - 1]?.body ?? ""}
        action={<Link className="ss-primary" href={activePath}>{t.backToTool}</Link>}
      />
    </>
  );
}
