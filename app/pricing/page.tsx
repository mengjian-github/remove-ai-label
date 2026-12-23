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
  return (
    <SiteChrome activePath={activePath} description={copy.description}>
      <PricingPage copy={copy} activePath={activePath} />
    </SiteChrome>
  );
}
