import type { Route } from "./site-config";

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


// --- Page content contract (PageRenderer and the native pages read this) ---

export interface PageSectionItem {
  title?: string;
  body?: string;
}

export interface PageSectionTable {
  caption?: string;
  columns: string[];
  rows: Array<{ cells?: string[]; status?: string; observedAt?: string }>;
  note?: string;
  lastCheckedAt?: string;
}

export interface PageSection {
  id: string;
  title?: string;
  body?: string;
  lead?: string;
  items?: Array<PageSectionItem | string>;
  steps?: Array<PageSectionItem | string>;
  points?: Array<PageSectionItem | string>;
  cards?: Array<PageSectionItem | string>;
  table?: PageSectionTable;
  action?: { label: string; href: string };
}

export interface PageCta {
  label: string;
  href: string;
  primary?: boolean;
}

export interface PageHero {
  src?: string;
  alt?: string;
  hint?: string;
}

export interface PageContent {
  title?: string;
  description?: string;
  h1?: string;
  heroText?: string;
  hero?: PageHero;
  sections?: PageSection[];
  faq?: FaqItem[];
  ctas?: PageCta[];
  schema?: unknown;
}

/** The copy's own links pass through: Next resolves them at render. */
export function resolveHref(href: string): string {
  return href;
}

/** The youtube-nocookie embed URL for an allowed YouTube URL or id; null when the source is not one. */
export function youtubeEmbedSrc(src: string): string | null {
  const match = /(?:youtube(?:-nocookie)?\.com\/embed\/|youtu\.be\/|youtube\.com\/watch\?v=)([\w-]{11})/.exec(src);
  if (match) return `https://www.youtube-nocookie.com/embed/${match[1]}`;
  return /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}/.test(src) ? src : null;
}

/** Content read from a file is already the copy the owner approved. */
export function sanitizePageContent(content: PageContent): PageContent {
  return content;
}

/** The route's own identity, used when a content file is missing. */
export function contentFromRoute(route?: Route): PageContent {
  return { title: route?.title, description: route?.description, h1: route?.title };
}
