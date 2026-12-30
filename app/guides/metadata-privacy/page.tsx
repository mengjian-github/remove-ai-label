import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import GuidesMetadataPrivacyPage from "@/components/native/GuidesMetadataPrivacyPage";
import { Section, inline } from "@/components/Layout";
import { loadPageContent } from "@/lib/content-loader";

const activePath = "/guides/metadata-privacy/";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await loadPageContent("guides-metadata-privacy");
  return {
    title: copy.title,
    description: copy.description,
    alternates: { canonical: activePath },
  };
}

export default async function Page() {
  const copy = await loadPageContent("guides-metadata-privacy");
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <GuidesMetadataPrivacyPage copy={copy} activePath={activePath} />
      <Section
        id="related-pages"
        title="Related page"
        lead={inline(
          "How this site handles the files you run here is set out in the [privacy policy](/privacy/). For cleaning many photos in one pass, see the [batch AI label cleaner](/batch-ai-label-cleaner/). For the fields that carry AI labels and how to check them, see the [AI label detection guide](/guides/ai-label-detection/). If a real photo was flagged as AI and you need to tell a file label from a platform notice, see [false AI labels on real photos](/guides/false-ai-labels/).",
        )}
      />
    </SiteChrome>
  );
}
