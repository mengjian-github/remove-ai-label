import type { ComponentType } from "react";

import type { PageContent, PolicySection } from "../../lib/content";

import type { FaqItem } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import PolicyPage from "./PolicyPage";
import PricingPage from "./PricingPage";
import SupportPage from "./SupportPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

/** Every page component here takes the same props: its own copy, the pieces the app page passes through, and the path it is on. */
export type NativeRouteProps = {
  copy?: PageContent;
  policyKey?: string;
  title?: string;
  description?: string;
  h1?: string;
  heroText?: string;
  updatedLabel?: string;
  updatedAt?: string;
  sections?: PolicySection[];
  faq?: FaqItem[];
  activePath: string;
};

/** What the app route passes: the shared page props plus Next's path params. */
export type NativePageProps = NativeRouteProps & {
  params?: Record<string, string>;
};

export const nativeRoutes: Record<string, ComponentType<NativePageProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": PolicyPage,
  "/privacy/": PolicyPage,
  "/pricing/": PricingPage,
  "/refund/": PolicyPage,
  "/support/": SupportPage,
  "/terms/": PolicyPage,
};

