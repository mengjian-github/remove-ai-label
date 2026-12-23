import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import HeroTool, { ToolPanel } from "@/components/Layout";
import { Section, Cards, Points } from "@/components/Layout";
import HomePage, { homeMeta } from "@/components/native/HomePage";
import { homeCopy } from "@/lib/content";

const copy = homeCopy();
const activePath = "/";

export const metadata: Metadata = {
  title: copy.title,
  description: copy.description,
  alternates: { canonical: activePath },
};

export default function Page() {
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <HeroTool
        eyebrow={copy.eyebrow ?? "Image metadata audit"}
        title={copy.h1}
        lede={copy.heroText}
        tool={<HomePage.Tool />}
      />
      <HomePage.Body sections={copy.sections} faq={copy.faq} />
    </SiteChrome>
  );
}
