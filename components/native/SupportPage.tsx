import Link from "next/link";
import { Section, Points, Faq, Closing } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SupportPageCopy } from "@/lib/content";
import type { Route } from "@/lib/site-config";

export default function SupportPage({
  copy,
  activePath,
}: {
  copy: SupportPageCopy;
  activePath: Route;
}) {
  const t = uiStringsFor("en");
  return (
    <>
      <Section id="support-head" level={1} title={copy.h1} lead={copy.heroText} />
      {copy.sections.map((section) => {
        const points =
          section.id === "channels" && section.points ? (
            <Points
              points={section.points.map((point) => ({
                title: point.title,
                body: point.body,
              }))}
            />
          ) : undefined;
        const body =
          section.id === "troubleshooting" && section.items ? (
            <ul className="rm-quiet-list">
              {section.items.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          ) : undefined;
        return (
          <Section key={section.id} id={section.id} title={section.title} aside={points}>
            {body ?? section.body}
          </Section>
        );
      })}
      <Faq
        faq={copy.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))}
        heading={t.faqHeading}
      />
      <Closing>
        <p>{copy.closing}</p>
        <Link className="ss-primary" href={activePath}>
          {t.backToTool}
        </Link>
      </Closing>
    </>
  );
}
