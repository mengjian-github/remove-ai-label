import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import PolicyPage from "@/components/native/PolicyPage";
import { policyCopy } from "@/lib/content";

const copy = policyCopy("privacy");
const activePath = "/privacy/";

export const metadata: Metadata = {
  title: copy.title,
  description: copy.description,
  alternates: { canonical: activePath },
};

export default function Page() {
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <PolicyPage
        policyKey="privacy"
        title={copy.title}
        description={copy.description}
        h1={copy.h1}
        heroText={copy.heroText}
        updatedLabel={copy.updatedLabel}
        updatedAt={copy.updatedAt}
        sections={copy.sections}
        faq={copy.faq}
        activePath={activePath}
      />
    </SiteChrome>
  );
}
