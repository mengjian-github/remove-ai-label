import Link from "next/link";
import { Section } from "@/components/Layout";
import { CopySection, PageClosing, PageFaq } from "./SectionParts";
import type { FaqItem, PageContent, PolicySection } from "@/lib/content";

/**
 * A policy page (privacy, terms, cookies, refund): the heading, then every
 * approved section of its copy in order, its FAQ as rows, and the closing
 * action. Each section keeps its frozen id as its anchor.
 */
export default function PolicyPage({
  copy,
  title,
  description,
  h1,
  heroText,
  sections,
  faq,
  activePath,
}: {
  copy?: PageContent;
  policyKey?: string;
  title?: string;
  description?: string;
  h1?: string;
  heroText?: string;
  updatedLabel?: string;
  updatedAt?: string;
  sections?: PolicySection[];
  faq?: FaqItem[];
  activePath: string;
}) {
  const c: PageContent = copy ?? {
    title,
    description,
    h1,
    heroText,
    sections: sections ?? [],
    faq: faq ?? [],
  };
  return (
    <>
      <Section id="policy-head" level={1} title={c.h1} lead={c.heroText} />

      {(c.sections ?? []).map((section) => (
        <CopySection key={section.id} section={section} />
      ))}

      <PageFaq faq={c.faq} />

      <PageClosing
        title="Questions about this policy?"
        action={{ label: "Write to us", href: "/contact/" }}
      />

      <p className="rm-note" style={{ textAlign: "center" }}>
        <Link prefetch={false} className="rm-quiet-link" href={activePath}>
          Back to the tool
        </Link>
      </p>
    </>
  );
}
