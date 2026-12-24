import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import ContactPage from "@/components/native/ContactPage";
import { contactCopy } from "@/lib/content";

const copy = contactCopy();
const activePath = "/contact/";

export const metadata: Metadata = {
  title: copy.title,
  description: copy.description,
  alternates: { canonical: activePath },
};

export default function Page() {
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <ContactPage
        h1={copy.h1 ?? ""}
        heroText={copy.heroText ?? ""}
        sections={copy.sections ?? []}
        activePath={activePath}
      />
    </SiteChrome>
  );
}
