/**
 * Typed accessor for the site's own configuration: the routes, brand,
 * navigation, footer groups and runtime requirements the plan fixed.
 * The raw JSON is the source of truth (content agents keep it in step with
 * the plan); this file only types it and normalises route paths.
 */
import raw from "./site-config.json";

type NavItem = { label: string; href: string };
type FooterGroup = { title: string; links: NavItem[] };
type RouteEntry = { path: string; title: string; description: string; ogImage?: string };

export interface SiteConfig {
  project_id: string;
  brandName: string;
  brandLogo: string | null;
  nav: NavItem[];
  footer: FooterGroup[];
  footerNote?: string;
  routes: RouteEntry[];
  defaultLocale?: string;
  locales?: string[];
  requiresBilling?: boolean;
  requiresAds?: boolean;
  requiresAnalytics?: boolean;
  requiresSignIn?: boolean;
  analyticsTags?: Record<string, unknown>;
  adTags?: Record<string, unknown>;
  [key: string]: unknown;
}

export const siteConfig = raw as unknown as SiteConfig;

/** Normalise a route path so "/" and "/pricing/" compare equal. */
export function normalizeRoutePath(path: string): string {
  const p = (path || "/").split("?")[0].split("#")[0];
  if (p === "/" || p === "") return "/";
  return p.endsWith("/") ? p : `${p}/`;
}

export function routeExists(path: string): boolean {
  const n = normalizeRoutePath(path);
  return siteConfig.routes.some((r) => normalizeRoutePath(r.path) === n);
}

/** The entry to /api/pay/checkout for a tier, with the site's own offer ids. */
export function checkoutHref(tierId: string, offerId?: string): string {
  const params = new URLSearchParams({ plan: tierId });
  if (offerId) params.set("offer", offerId);
  return `/api/pay/checkout?${params.toString()}`;
}

export default siteConfig;
