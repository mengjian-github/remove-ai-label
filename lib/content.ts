import type { Route } from "./site-config";

export type FaqItem = { question: string; answer: string };

export type SectionCta = {
  label: string;
  href: string;
  primary?: boolean;
};

/** The pricing page's own closing action shape (copy/pricing.json "cta"). */
export type PageCta = { label: string; href: string; primary?: boolean };

/**
 * One line of a copy list: either a plain sentence the copy wrote, or a
 * `{ title, body }` pair where the title labels the item. Both forms appear
 * in the frozen copy, so every renderer takes the union and narrows.
 */
export type PageSectionItem = string | { title?: string; body?: string };

export type PageSectionTable = {
  caption?: string;
  columns: string[];
  /** A row's cells: plain strings, or a string with markdown inline links in them. */
  rows: Array<{ cells: string[] }>;
  note?: string;
};

/** One entry in a section's list: a bare line, or an item with its own title. */
export type ContentSectionItem = string | { title?: string; body?: string };

export type PageSection = {
  id: string;
  title: string;
  body?: string;
  items?: ContentSectionItem[];
  /** The same list shape under the name "steps" (the how-it-works grid). */
  steps?: ContentSectionItem[];
  bullets?: ContentSectionItem[];
  table?: PageSectionTable;
  cta?: SectionCta;
  /** The homepage feature cards, shaped `{ title, body }` in the copy. */
  cards?: Array<{ title?: string; body?: string }>;
  /** A section's own point list, shaped `{ title, body }`. */
  points?: Array<{ title?: string; body?: string }>;
  /** A section's own closing action. */
  action?: SectionCta;
};

/** A policy page's section (privacy, terms, cookies, refund). */
export type PolicySection = PageSection;

export type PageContent = {
  title?: string;
  description?: string;
  h1?: string;
  heroText?: string;
  sections?: PageSection[];
  faq?: FaqItem[];
  lastCheckedAt?: string | null;
  /** A policy page's "last updated" label and date, when the copy writes them. */
  updatedLabel?: string;
  updatedAt?: string;
  schema?: unknown;
  hero?: { src?: string; hint?: string };
  /** The homepage hero's lead points, and the "why" section's list, both
   * shaped `{ title, body }` in the frozen copy. */
  points?: Array<{ title?: string; body?: string }>;
  /** The homepage feature cards and the pricing tiers, both `{ title, body }`. */
  cards?: Array<{ title?: string; body?: string }>;
  /** The homepage privacy note's action. */
  action?: { label: string; href: string };
  /** The homepage's closing quote (the owner's own words in the copy). */
  quote?: { text?: string; author?: string };
  /** The pricing page's closing action. */
  cta?: PageCta;
  [key: string]: unknown;
};

/** How the frozen copy names the same thing in different files. */
export type ContactSectionItem = PageSectionItem;
export type SupportSectionItem = PageSectionItem;
export type ContactCopy = PageContent;
export type SupportCopy = PageContent;
export type PolicyCopy = PageContent;
export type PricingCopy = PageContent;
export type HomeCopy = PageContent;

/**
 * A section item narrowed to the pair form: a plain string becomes an
 * untitled line, so list renderers always read `{ title, body }`.
 */
export function toItem(item: ContentSectionItem): { title: string; body: string } {
  return typeof item === "string"
    ? { title: "", body: item }
    : { title: item.title ?? "", body: item.body ?? "" };
}

export const normalizeItem = toItem;

export function policyCopy(key: string): PolicyCopy {
  return readPageContent(key);
}

export function youtubeEmbedSrc(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  return match ? `https://www.youtube-nocookie.com/embed/${match[1]}` : null;
}

/** A section's list, whichever key the copy used, in pair form. */
export function sectionItems(section: PageSection): Array<{ title: string; body: string }> {
  const source = section.items ?? section.steps ?? section.bullets;
  if (!source) return [];
  return source.map(toItem);
}

export function readPageContent(key: string): PageContent {
  const mod = require(`../content/${key}.json`) as PageContent;
  return mod;
}

export const homeCopy = (): HomeCopy => readPageContent("home");
export const contactCopy = (): ContactCopy => readPageContent("contact");
export const privacyCopy = (): PolicyCopy => readPageContent("privacy");
export const termsCopy = (): PolicyCopy => readPageContent("terms");
export const cookiesCopy = (): PolicyCopy => readPageContent("cookies");
export const refundCopy = (): PolicyCopy => readPageContent("refund");
export const pricingCopy = (): PricingCopy => readPageContent("pricing");
export const supportCopy = (): SupportCopy => readPageContent("support");

/** A content file's own `lastCheckedAt`, when the copy carries one. */
export function latestCheckedAt(content: PageContent): string | null {
  return typeof content.lastCheckedAt === "string" ? content.lastCheckedAt : null;
}

export function sanitizePageContent(content: PageContent): PageContent {
  return content;
}

/** The route's own identity, used when a content file is missing. */
export function contentFromRoute(route?: Route): PageContent {
  return { title: route?.title, description: route?.description, h1: route?.title };
}

/**
 * Resolve a link href in the approved copy: the copy may write "/pricing" or
 * "/pricing/" or "https://example.com". Keep absolute URLs and hashes as
 * written; give internal paths their trailing slash so the next build's static
 * export finds them (a trailing slash is the export's own shape).
 */
export function resolveHref(href: string): string {
  if (/^(https?:)?\/\//i.test(href) || href.startsWith("#") || href.startsWith("mailto:")) {
    return href;
  }
  if (!href.startsWith("/")) return href;
  return href.endsWith("/") ? href : `${href}/`;
}
