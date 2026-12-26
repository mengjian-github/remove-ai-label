import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import PolicyPage from "./PolicyPage";
import PricingPage from "./PricingPage";
import SupportPage from "./SupportPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  [key: string]: unknown;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage as ComponentType<NativeRouteProps>,
  "/contact/": ContactPage as ComponentType<NativeRouteProps>,
  "/cookies/": PolicyPage as ComponentType<NativeRouteProps>,
  "/privacy/": PolicyPage as ComponentType<NativeRouteProps>,
  "/pricing/": PricingPage as ComponentType<NativeRouteProps>,
  "/refund/": PolicyPage as ComponentType<NativeRouteProps>,
  "/support/": SupportPage as ComponentType<NativeRouteProps>,
  "/terms/": PolicyPage as ComponentType<NativeRouteProps>,
};

