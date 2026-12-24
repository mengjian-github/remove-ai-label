import configJson from "./site-config.json";

/** One navigation entry: where a link goes and what it says. */
export interface NavItem {
  label: string;
  href: string;
}

/** One route of the site, as site-config.json declares it. */
export interface Route {
  /**
   * Every route carries its own extras from site-config.json (contentKey,
   * navLabel, …); the index signature keeps that object assignable to Route.
   */
  [key: string]: unknown;
  path: string;
  contentKey: string;
  title: string;
  description: string;
  index?: boolean;
  canonical?: string;
  navLabel?: string;
  ogImage?: string;
  localeRootPath?: boolean;
  hrefLang?: string;
  role?: string | null;
  routeArchetype?: string;
  coverageMode?: string;
  indexPolicy?: string;
  publicExposure?: boolean;
  routeCompositionRequired?: boolean;
  compositionIdOrTemplateFamily?: string | null;
  representativeScreenId?: string | null;
  designIrHash?: string | null;
  requiredStates?: string[];
  requiredActions?: string[];
  copyContractRef?: string;
  verdict?: string;
  lastModified?: string;
}

/** The route table of one translated locale. */
export interface SiteLocale {
  code: string;
  name: string;
  ogLocale?: string;
  /** ISO 639-1 tag used for the `hreflang` on alternate links. */
  hrefLang?: string;
  routes: Route[];
}

export interface SiteConfig {
  title: string;
  description: string;
  brandName: string;
  domain: string;
  language: string;
  locales?: SiteLocale[];
  /** ISO 639-1 tag used for the `hreflang` on alternate links. */
  routes: Route[];
  nav: NavItem[];
  navGroups: Array<{ title: string; links: NavItem[] }>;
  navMore: Array<{ title: string; links: NavItem[] }>;
  design: Record<string, unknown>;
  visual?: { colors?: { background?: string }; [key: string]: unknown };
  composition: Record<string, unknown>;
  routeCompositions: Record<string, unknown>;
  capabilities: unknown[];
  toolSpecs?: Array<{ id: string; title: string; jtbd: string; acceptance: string[] }>;
  runtimeRequirements: {
    requiresCapability: boolean;
    requiredCapabilityOperations: string[];
    requiresAuth: boolean;
    requiresBilling: boolean;
    toolPromises?: string[];
  };
  publicSalesAllowed: boolean;
  freeFirstLaunch?: { reason?: string; deferred?: string[] } | boolean;
  runtimePrivacy?: {
    analytics?: string;
    requiresConsent?: boolean;
    localProcessingOnly?: boolean;
    networkCalls?: string[];
  };
  demandSelectionHash: string;
  assetPlan: Array<Record<string, unknown>>;
  recipeCss: string;
  qualityContractVersion: string;
  runtimeCapabilityTruth: Record<string, unknown>;
  fontLinks?: string[];
  ogImage?: string | null;
  brandLogo: string;
  footerGroups: Array<{ title: string; links: NavItem[] }>;
  footerNote: string;
  googleSiteVerification?: string;
  [key: string]: unknown;
}

const config = configJson as unknown as SiteConfig;

/** The site's configuration as site-config.json declares it. */
export const siteConfig = config;
export default config;

/**
 * Collapse "/pricing" and "/pricing/" to one key so a link and its route
 * match. Nested dynamic routes stay whole: a slug is not a directory.
 */
export function normalizeRoutePath(path: string): string {
  return path === "/" || path === "" ? "/" : path.replace(/\/+$/, "");
}

/** True when the site has a route at this path. */
export function routeExists(path: string): boolean {
  const n = normalizeRoutePath(path);
  if (config.routes.some((r) => normalizeRoutePath(r.path) === n)) return true;
  for (const locale of config.locales ?? []) {
    if (n === `/${locale.code}` || n === `/${locale.code}/`) return true;
    if (n.startsWith(`/${locale.code}/`)) return true;
  }
  return false;
}

/** Resolve a request path to its route, and the locale that serves it. */
export function resolveRoute(
  path: string,
): { route: Route; locale?: SiteLocale } | null {
  const n = normalizeRoutePath(path);
  const route = config.routes.find((r) => normalizeRoutePath(r.path) === n);
  if (route) return { route };
  for (const locale of config.locales ?? []) {
    const prefix = `/${locale.code}`;
    if (n === prefix || n === `${prefix}/`) {
      const home = locale.routes.find(
        (r) => normalizeRoutePath(r.path) === "/",
      );
      if (home) return { route: home, locale };
    }
    if (n.startsWith(`${prefix}/`)) {
      const rest = n.slice(prefix.length);
      const found = locale.routes.find(
        (r) => normalizeRoutePath(r.path) === rest,
      );
      if (found) return { route: found, locale };
    }
  }
  return null;
}

/** The public path of a route inside one locale. */
export function localePublicPath(localeCode: string, path: string): string {
  const n = normalizeRoutePath(path);
  return n === "/" ? `/${localeCode}/` : `/${localeCode}${n}`;
}

/** The site's origin: its configured domain, or the build's own address. */
export function siteOrigin(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  return `https://${config.domain}`;
}

/** Absolute URL for a path (or an already absolute URL) on this site. */
export function absoluteSiteUrl(path = "/"): string {
  if (/^https?:\/\//i.test(path)) return path;
  const withSlash = path.startsWith("/") ? path : `/${path}`;
  return `${siteOrigin()}${withSlash}`;
}

/**
 * Hreflang cluster for a page: empty on a single-language site and on pages
 * no locale translated, so those emit no alternate markup at all.
 */
export function hreflangAlternates(
  path: string,
): Array<{ hrefLang: string; href: string }> {
  const locales = config.locales ?? [];
  if (locales.length === 0) return [];
  const n = normalizeRoutePath(path);
  const alternates: Array<{ hrefLang: string; href: string }> = [];
  for (const locale of locales) {
    const match = locale.routes.find(
      (r) =>
        normalizeRoutePath(r.path) === n ||
        normalizeRoutePath(r.path) === `/${locale.code}${n}`,
    );
    if (match) {
      alternates.push({
        hrefLang: locale.hrefLang ?? locale.code,
        href: absoluteSiteUrl(localePublicPath(locale.code, match.path)),
      });
    }
  }
  const base = config.routes.find((r) => normalizeRoutePath(r.path) === n);
  if (base) {
    alternates.push({
      hrefLang: "x-default",
      href: absoluteSiteUrl(normalizeRoutePath(base.path)),
    });
  }
  return alternates;
}

/** The nav of one locale, projected from its own route table. */
export function localeNav(locale: SiteLocale): NavItem[] {
  return locale.routes.map((route) => ({
    label: route.navLabel || route.title,
    href: localePublicPath(locale.code, route.path),
  }));
}

export function localeNavGroups(
  locale: SiteLocale,
): Array<{ title: string; links: NavItem[] }> {
  return config.navGroups.map((group) => ({
    title: group.title,
    links: group.links.map((link) => ({
      label: link.label,
      href: localePublicPath(locale.code, link.href),
    })),
  }));
}

export function localeNavMore(
  locale: SiteLocale,
): Array<{ title: string; links: NavItem[] }> {
  return config.navMore.map((group) => ({
    title: group.title,
    links: group.links.map((link) => ({
      label: link.label,
      href: localePublicPath(locale.code, link.href),
    })),
  }));
}

/** The Open Graph locale for a language code. */
export function ogLocaleFor(code: string, ogLocale?: string): string {
  if (ogLocale) return ogLocale;
  const base = code.split("-")[0] ?? code;
  return `${base}_${base.toUpperCase()}`;
}

/** True for a preview build: previews are never indexed. */
export function isPreviewDeployment(): boolean {
  return process.env.NEXT_PUBLIC_BUILD_ENV !== "production";
}
