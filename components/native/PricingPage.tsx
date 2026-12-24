import Link from "next/link";
import { Section, Plans, PlanCard } from "@/components/Layout";
import { CopySection, PageClosing } from "./SectionParts";
import type { PageContent } from "@/lib/content";

/**
 * Pricing: the three plans side by side with their period switch, then every
 * approved section of content/pricing.json in order — limits table, the
 * first-month offer, what the paid plans change, and the FAQ questions as
 * rows. Nothing is sold from this page while the site launches free first.
 */
export default function PricingPage({
  copy,
  activePath,
}: {
  copy: PageContent;
  activePath: string;
}) {
  const sections = copy.sections ?? [];

  const tiers = [
    {
      name: "Free",
      price: "$0",
      period: "forever",
      note: "Every photo, on your own device.",
      includes: [
        "Unlimited photos on your own device",
        "Full metadata audit before and after",
        "Export a clean copy or keep the original",
        "Works offline once the page has loaded",
      ],
      action: (
        <Link className="ss-primary" href={activePath}>
          Clean a photo free
        </Link>
      ),
    },
    {
      name: "Pro",
      price: "$9",
      period: "per month",
      note: "$1 for your first month, then $9. Cancel any time.",
      includes: [
        "200 photo cleanups a month",
        "ZIP batches: up to 20 photos per file",
        "Saved presets for repeat jobs",
        "Priority replies on support",
      ],
      action: (
        <span className="rm-tier-soon" aria-disabled="true">
          Coming soon
        </span>
      ),
    },
    {
      name: "Studio",
      price: "$29",
      period: "per month",
      note: "For teams cleaning work in batches.",
      includes: [
        "1,000 photo cleanups a month",
        "ZIP batches: up to 50 photos per file",
        "Shared presets for the whole team",
        "Billing receipts by email",
      ],
      action: (
        <span className="rm-tier-soon" aria-disabled="true">
          Coming soon
        </span>
      ),
    },
  ];

  return (
    <>
      <Section
        id="pricing-head"
        level={1}
        title={copy.h1}
        lead={copy.heroText}
        aside={
          <p className="rm-note">
            Free is the plan this site launches with. Pro and Studio open later.
          </p>
        }
      />

      <Section id="plans" title="Three plans">
        <Plans>
          {tiers.map((tier) => (
            <PlanCard
              key={tier.name}
              name={tier.name}
              price={tier.price}
              period={tier.period}
              terms={tier.note}
              features={tier.includes}
              action={tier.action}
            />
          ))}
        </Plans>
      </Section>

      {sections
        .filter((section) => section.id !== "plans")
        .map((section) => (
          <CopySection key={section.id} section={section} />
        ))}

      <PageClosing
        title="Start with the free plan"
        action={{ label: "Clean a photo free", href: "/" }}
      />
    </>
  );
}
