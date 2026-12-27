import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import BatchAiLabelCleanerPage from "@/components/native/BatchAiLabelCleanerPage";
import { loadPageContent } from "@/lib/content-loader";

const activePath = "/batch-ai-label-cleaner/";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await loadPageContent("batch-ai-label-cleaner");
  return {
    title: copy.title,
    description: copy.description,
    alternates: { canonical: activePath },
  };
}

export default async function Page() {
  const copy = await loadPageContent("batch-ai-label-cleaner");
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <BatchAiLabelCleanerPage copy={copy} activePath={activePath} />
    </SiteChrome>
  );
}
