import Link from "next/link";
import { Section, Plans, PlanCard } from "@/components/Layout";
import RestorePurchase from "./RestorePurchase";
import { CopySection, PageClosing, PageFaq } from "./SectionParts";
import type { PageContent } from "@/lib/content";

/**
 * Pricing: the three plans side by side with the kit's monthly / annual
 * switch, then every approved section of content/pricing.json in order —
 * limits table, the first-month offer, what the paid plans change, and the
 * FAQ questions as rows. Both period sets stay in the HTML; the switch's
 * radios and each card's data-billing attribute decide which set shows.
 */
export default function PricingPage({
  copy,
  activePath,
}: {
  copy: PageContent;
  activePath: string;
}) {
  const sections = copy.sections ?? [];

  const freeIncludes = [
    "Up to 10 photos per batch on your device",
    "Full metadata audit before and after",
    "Export a clean copy or keep the original",
    "Works offline once the page has loaded",
  ];
  const proIncludes = [
    "200 photo cleanups a month",
    "ZIP batches of up to 200 photos",
    "Saved presets for repeat jobs",
    "Before and after reports",
  ];
  const studioIncludes = [
    "500 photo cleanups a month",
    "ZIP batches of up to 500 photos",
    "Saved presets and batch history",
    "Priority support",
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
            Free stays free. Pro and Studio check out through Stripe — card
            details never reach this site.
          </p>
        }
      />

      <Section id="plans" title="Three plans">
        <Plans periods={{ month: "Monthly", year: "Annual" }}>
          <PlanCard
            name="Free"
            price="$0"
            period="forever"
            terms="Every photo, on your own device."
            features={freeIncludes}
            action={
              <Link className="ss-primary" href={activePath}>
                Clean a photo free
              </Link>
            }
          />
          <PlanCard
            name="Pro"
            price="$1"
            period={
              <>
                first month · <del>$10</del>
              </>
            }
            terms="then $10/mo after your first month. Annual billing is $100."
            features={proIncludes}
            billing="month"
            action={
              <a
                className="ss-primary"
                href="/api/pay/checkout?plan=pro"
                data-shipsite-checkout
                data-product="pro"
              >
                Get Pro
              </a>
            }
          />
          <PlanCard
            name="Studio"
            price="$20"
            period="per month"
            terms="For larger batches. Annual billing is $200."
            features={studioIncludes}
            billing="month"
            action={
              <a
                className="ss-primary"
                href="/api/pay/checkout?plan=studio"
                data-shipsite-checkout
                data-product="studio"
              >
                Get Studio
              </a>
            }
          />
          <PlanCard
            name="Pro"
            price="$100"
            period="per year"
            terms="Same plan, billed once a year — for anyone cleaning images every month."
            billing="year"
            action={
              <a
                className="ss-primary"
                href="/api/pay/checkout?plan=pro-annual"
                data-shipsite-checkout
                data-product="pro-annual"
              >
                Get Pro
              </a>
            }
          />
          <PlanCard
            name="Studio"
            price="$200"
            period="per year"
            terms="Same plan, billed once a year — for teams running large batches year-round."
            billing="year"
            action={
              <a
                className="ss-primary"
                href="/api/pay/checkout?plan=studio-annual"
                data-shipsite-checkout
                data-product="studio-annual"
              >
                Get Studio
              </a>
            }
          />
        </Plans>
        <RestorePurchase />
        <p className="rm-note" style={{ marginTop: "1.25rem" }}>
          Already subscribed?{" "}
          <a href="/api/pay/portal" data-shipsite-billing-portal>
            Manage or cancel your subscription
          </a>{" "}
          in the billing portal.
        </p>
      </Section>

      {sections
        .filter((section) => section.id !== "plans")
        .map((section) =>
          section.id === "faq" && copy.faq?.length ? (
            <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
              <PageFaq faq={copy.faq} />
            </Section>
          ) : (
            <CopySection key={section.id} section={section} />
          ),
        )}

      <PageClosing
        title="Start with the free plan"
        action={{ label: "Clean a photo free", href: "/" }}
      />
    </>
  );
}
