import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import GuidesFalseAiLabelsPage from "@/components/native/GuidesFalseAiLabelsPage";
import { loadPageContent } from "@/lib/content-loader";

const activePath = "/guides/false-ai-labels/";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await loadPageContent("guides-false-ai-labels");
  return {
    title: copy.title,
    description: copy.description,
    alternates: { canonical: activePath },
  };
}

export default async function Page() {
  const copy = await loadPageContent("guides-false-ai-labels");
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <GuidesFalseAiLabelsPage copy={copy} activePath={activePath} />
    </SiteChrome>
  );
}
