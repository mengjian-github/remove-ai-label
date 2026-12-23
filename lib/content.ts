/**
 * Typed access to the approved copy in content/*.json. The JSON files are the
 * source of truth (the copy agent and the plan wrote them); this file only
 * types them so pages render without `any`.
 */
import privacyJson from "@/content/privacy.json";
import termsJson from "@/content/terms.json";
import cookiesJson from "@/content/cookies.json";
import refundJson from "@/content/refund.json";
import supportJson from "@/content/support.json";
import contactJson from "@/content/contact.json";
import homeJson from "@/content/home.json";
import pricingJson from "@/content/pricing.json";

export type PolicyKey = "privacy" | "terms" | "cookies" | "refund";

export interface PolicySection {
  id: string;
  title: string;
  body: string;
  items?: string[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface PolicyCopy {
  title: string;
  description: string;
  h1: string;
  heroText: string;
  updatedAt: string;
  updatedLabel: string;
  sections: PolicySection[];
  faq?: FaqItem[];
}

const policySources: Record<PolicyKey, unknown> = {
  privacy: privacyJson,
  terms: termsJson,
  cookies: cookiesJson,
  refund: refundJson,
};

export function policyCopy(key: PolicyKey): PolicyCopy {
  const raw = policySources[key] as Record<string, unknown>;
  return {
    title: String(raw.title ?? ""),
    description: String(raw.description ?? ""),
    h1: String(raw.h1 ?? ""),
    heroText: String(raw.heroText ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
    updatedLabel: String(raw.updatedLabel ?? "Last updated"),
    sections: (raw.sections as PolicySection[]) ?? [],
    faq: (raw.faq as FaqItem[]) ?? [],
  };
}

export interface SupportCopy {
  title: string;
  description: string;
  h1: string;
  heroText: string;
  sections: Array<{ id: string; title: string; body: string; items?: string[] }>;
  faq: FaqItem[];
}

export function supportCopy(): SupportCopy {
  const raw = supportJson as unknown as Record<string, unknown>;
  return {
    title: String(raw.title ?? ""),
    description: String(raw.description ?? ""),
    h1: String(raw.h1 ?? ""),
    heroText: String(raw.heroText ?? ""),
    sections: (raw.sections as SupportCopy["sections"]) ?? [],
    faq: (raw.faq as FaqItem[]) ?? [],
  };
}

export interface ContactCopy {
  title: string;
  description: string;
  h1: string;
  heroText: string;
  sections: Array<{ id: string; title: string; body: string }>;
}

export function contactCopy(): ContactCopy {
  const raw = contactJson as unknown as Record<string, unknown>;
  return {
    title: String(raw.title ?? ""),
    description: String(raw.description ?? ""),
    h1: String(raw.h1 ?? ""),
    heroText: String(raw.heroText ?? ""),
    sections: (raw.sections as ContactCopy["sections"]) ?? [],
  };
}

export interface HomeCopy {
  title: string;
  description: string;
  h1: string;
  heroText: string;
  eyebrow?: string;
  sections: Array<{
    id: string;
    title: string;
    body: string;
    items?: string[];
    steps?: Array<{ title: string; body: string }>;
    table?: { caption?: string; columns: string[]; rows: Array<{ cells: string[]; status?: string }> };
  }>;
  faq?: FaqItem[];
}

export function homeCopy(): HomeCopy {
  const raw = homeJson as unknown as Record<string, unknown>;
  return {
    title: String(raw.title ?? ""),
    description: String(raw.description ?? ""),
    h1: String(raw.h1 ?? ""),
    heroText: String(raw.heroText ?? ""),
    eyebrow: raw.eyebrow ? String(raw.eyebrow) : undefined,
    sections: (raw.sections as HomeCopy["sections"]) ?? [],
    faq: (raw.faq as FaqItem[]) ?? [],
  };
}

export interface PricingPlan {
  id: string;
  name: string;
  monthlyPrice: string;
  annualPrice: string;
  monthlyNote: string;
  annualNote: string;
  blurb: string;
  features: string[];
  featureHeading: string;
  cta: string;
  paid: boolean;
}

export interface PricingCopy {
  title: string;
  description: string;
  h1: string;
  heroText: string;
  plans: PricingPlan[];
  recommended: string;
  recommendedBadge: string;
  entryOffer?: { id: string; label: string; terms: string };
  compareTitle: string;
  compareLede: string;
  tableCaption: string;
  compareTable: {
    columns: string[];
    rows: Array<{ cells: string[]; status: string }>;
  };
  lastCheckedAt?: string;
  billingTitle: string;
  billingLede: string;
  billingBullets: string[];
  faqTitle: string;
  faqLede: string;
  faq: FaqItem[];
}

export function pricingCopy(): PricingCopy {
  const raw = pricingJson as unknown as Record<string, unknown>;
  return raw as unknown as PricingCopy;
}
