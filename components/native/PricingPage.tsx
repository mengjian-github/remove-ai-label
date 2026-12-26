"use client";

import Link from "next/link";
import { useState } from "react";
import { Section, Plans, PlanCard } from "@/components/Layout";
import { CopySection, PageClosing } from "./SectionParts";
import type { PageContent } from "@/lib/content";

type Tier = {
  name: string;
  price: string;
  period: string;
  note: string;
  includes: string[];
  product?: string;
};

const MONTHLY_TIERS: Tier[] = [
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
    product: "pro",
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
    product: "studio",
  },
];

const ANNUAL_TIERS: Tier[] = [
  {
    name: "Pro",
    price: "$100",
    period: "per year",
    note: "Two months free against monthly billing.",
    includes: MONTHLY_TIERS[1].includes,
    product: "pro-annual",
  },
  {
    name: "Studio",
    price: "$200",
    period: "per year",
    note: "Two months free against monthly billing.",
    includes: MONTHLY_TIERS[2].includes,
    product: "studio-annual",
  },
];

function TierAction({ tier }: { tier: Tier }) {
  if (!tier.product) {
    return (
      <Link className="ss-primary" href="/">
        Clean a photo free
      </Link>
    );
  }
  return (
    <a
      className="ss-primary"
      href={`/api/pay/checkout?plan=${tier.product}`}
      data-shipsite-checkout
      data-product={tier.product}
    >
      Choose {tier.name}
    </a>
  );
}

/**
 * Pricing: the three plans side by side with their period switch, then every
 * approved section of content/pricing.json in order — limits table, the
 * first-month offer, what the paid plans change, and the FAQ questions as
 * rows. Paid plans check out through the site's own /api/pay/checkout; both
 * the monthly and the annual set stay in the page's HTML and the switch only
 * decides which set is visible.
 */
export default function PricingPage({
  copy,
  activePath,
}: {
  copy: PageContent;
  activePath: string;
}) {
  const sections = copy.sections ?? [];
  const [annual, setAnnual] = useState(false);
  const tiers = annual ? ANNUAL_TIERS : MONTHLY_TIERS;
  const offScreen = annual ? MONTHLY_TIERS.slice(1) : ANNUAL_TIERS;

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
            Free stays free. Pro and Studio check out securely through Stripe.
          </p>
        }
      />

      <Section id="plans" title="Three plans">
        <div
          className="rm-period-switch"
          role="group"
          aria-label="Billing period"
        >
          <button
            type="button"
            aria-pressed={!annual}
            onClick={() => setAnnual(false)}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={annual}
            onClick={() => setAnnual(true)}
          >
            Annual
          </button>
        </div>
        <Plans>
          {tiers.map((tier) => (
            <PlanCard
              key={`${tier.name}-${tier.period}`}
              name={tier.name}
              price={tier.price}
              period={tier.period}
              terms={tier.note}
              features={tier.includes}
              action={<TierAction tier={tier} />}
            />
          ))}
          {/* The other period's plans stay in the HTML, hidden from view and
              from the accessibility tree until the switch flips. */}
          {offScreen.map((tier) => (
            <div key={`${tier.name}-${tier.period}`} hidden>
              <PlanCard
                name={tier.name}
                price={tier.price}
                period={tier.period}
                terms={tier.note}
                features={tier.includes}
                action={<TierAction tier={tier} />}
              />
            </div>
          ))}
        </Plans>
        <p className="rm-note">
          <a href="/api/pay/portal" data-shipsite-billing-portal>
            Manage or cancel subscription
          </a>{" "}
          — opens the Stripe billing portal for your Pro or Studio plan.
        </p>
      </Section>

      {sections
        .filter((section) => section.id !== "plans")
        .map((section) => (
          <CopySection key={section.id} section={section} />
        ))}

      <PageClosing
        title="Start with the free plan"
        action={{ label: "Clean a photo free", href: activePath === "/pricing" ? "/" : activePath }}
      />
    </>
  );
}
