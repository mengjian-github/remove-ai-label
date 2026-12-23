import Link from "next/link";
import { Section } from "@/components/Layout";
import { CopySection, PageClosing, PageFaq } from "./SectionParts";
import type { PageContent } from "@/lib/content";

/**
 * A policy page (privacy, terms, cookies, refund): the heading, then every
 * approved section of its copy in order, its FAQ as rows, and the closing
 * action. Each section keeps its frozen id as its anchor.
 */
export default function PolicyPage({
  copy,
  activePath,
}: {
  copy: PageContent;
  activePath: string;
}) {
  return (
    <>
      <Section id="policy-head" level={1} title={copy.h1} lead={copy.heroText} />

      {(copy.sections ?? []).map((section) => (
        <CopySection key={section.id} section={section} />
      ))}

      <PageFaq faq={copy.faq} />

      <PageClosing
        title="Questions about this policy?"
        action={{ label: "Write to us", href: "/contact/" }}
      />

      <p className="rm-note" style={{ textAlign: "center" }}>
        <Link className="rm-quiet-link" href={activePath}>
          Back to the tool
        </Link>
      </p>
    </>
  );
}
