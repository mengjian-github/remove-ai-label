import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import PolicyPage from "@/components/native/PolicyPage";
import { Section, inline } from "@/components/Layout";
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
      <Section
        id="related-guides"
        title="Related guide"
        lead={inline(
          "Photos often carry GPS location in their EXIF metadata. [Read how to remove GPS EXIF metadata before sharing a photo](/guides/metadata-privacy/), then rescan the export to prove the location fields are gone.",
        )}
      />
    </SiteChrome>
  );
}
