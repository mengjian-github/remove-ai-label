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
        "Up to 10 photos per batch on your device",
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
      price: "$10",
      period: "per month",
      note: "$1 for your first month, then $10. Annual billing is $100.",
      includes: [
        "200 photo cleanups a month",
        "ZIP batches of up to 200 photos",
        "Saved presets for repeat jobs",
        "Before and after reports",
      ],
      action: (
        <span className="rm-tier-soon" aria-disabled="true">
          Coming soon
        </span>
      ),
    },
    {
      name: "Studio",
      price: "$20",
      period: "per month",
      note: "For larger batches. Annual billing is $200.",
      includes: [
        "500 photo cleanups a month",
        "ZIP batches of up to 500 photos",
        "Saved presets and batch history",
        "Priority support",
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
        className="rm-display-title"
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
