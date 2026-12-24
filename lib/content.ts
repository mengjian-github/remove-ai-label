export type FaqItem = { question: string; answer: string };

export type SectionCta = {
  label: string;
  href: string;
  primary?: boolean;
};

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
};

export type PageContent = {
  title?: string;
  description?: string;
  h1?: string;
  heroText?: string;
  sections?: PageSection[];
  faq?: FaqItem[];
  lastCheckedAt?: string | null;
  schema?: unknown;
  hero?: { src?: string; hint?: string };
  [key: string]: unknown;
};

/** How the frozen copy names the same thing in different files. */
export type ContactSectionItem = string | { title?: string; body?: string };
export type SupportSectionItem = string | { title?: string; body?: string };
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

/** A policy page's section (privacy, terms, cookies, refund). */
export type PolicySection = PageSection;

export function policyCopy(key: string): PolicyCopy {
  return readPageContent(key);
}

export function youtubeEmbedSrc(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  return match ? `https://www.youtube-nocookie.com/embed/${match[1]}` : null;
}

/** A section's list, whichever key the copy used, in pair form. */
export function sectionItems(section: PageSection): Array<{ title: string; body: string }> {
  const source = section.items ?? section.steps;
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
