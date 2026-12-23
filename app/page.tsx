import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import HomePage from "@/components/native/HomePage";
import { homeCopy } from "@/lib/content";
import type { PageContent } from "@/lib/content";

const copy = homeCopy() as unknown as PageContent;
const activePath = "/";

export const metadata: Metadata = {
  title: copy.title,
  description: copy.description,
  alternates: { canonical: activePath },
};

export default function Page() {
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <HomePage copy={copy} />
    </SiteChrome>
  );
}
