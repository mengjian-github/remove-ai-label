import type { Metadata } from "next";
import SiteChrome from "@/components/site/SiteChrome";
import PricingPage from "@/components/native/PricingPage";
import { pricingCopy } from "@/lib/content";

const copy = pricingCopy();
const activePath = "/pricing/";

export const metadata: Metadata = {
  title: copy.title,
  description: copy.description,
  alternates: { canonical: activePath },
};

export default function Page() {
  // The frozen copy carries this page's structured data (PRD /pricing/:
  // BreadcrumbList + FAQPage — the same five questions the page lists). The
  // native route renders it here; on other routes PageRenderer owns it.
  const schema = copy.schema ?? null;
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      {schema ? (
        <script type="application/ld+json">{JSON.stringify(schema)}</script>
      ) : null}
      <PricingPage copy={copy} activePath={activePath} />
    </SiteChrome>
  );
}
