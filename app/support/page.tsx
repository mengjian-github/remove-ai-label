import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import SupportPage from "@/components/native/SupportPage";
import { supportCopy } from "@/lib/content";

const copy = supportCopy();
const activePath = "/support/";

export const metadata: Metadata = {
  title: copy.title,
  description: copy.description,
  alternates: { canonical: activePath },
};

export default function Page() {
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <SupportPage
        h1={copy.h1 ?? ""}
        heroText={copy.heroText ?? ""}
        sections={copy.sections ?? []}
        faq={copy.faq ?? []}
        activePath={activePath}
      />
    </SiteChrome>
  );
}
