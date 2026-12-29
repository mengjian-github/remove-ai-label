import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import GuidesAiLabelDetectionPage from "@/components/native/GuidesAiLabelDetectionPage";
import { loadPageContent } from "@/lib/content-loader";

const activePath = "/guides/ai-label-detection/";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await loadPageContent("guides-ai-label-detection");
  return {
    title: copy.title,
    description: copy.description,
    alternates: { canonical: activePath },
  };
}

export default async function Page() {
  const copy = await loadPageContent("guides-ai-label-detection");
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <GuidesAiLabelDetectionPage copy={copy} activePath={activePath} />
    </SiteChrome>
  );
}
