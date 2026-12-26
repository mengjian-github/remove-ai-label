"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

// The site's own analytics loader: it renders nothing and appends every tag
// under lib/site-config.json's analyticsTags (GA4, Clarity, Google Tag
// Manager, the Cloudflare Web Analytics beacon and the owner's Plausible) on
// the production build only, so previews and local runs never report.
// No <script> in authored JSX: each vendor's bootstrap is ordinary code run
// in this effect, then its loader script element is appended to the head.
// Each tag is guarded by a data-analytics-id so React remounts and soft
// navigations never add a duplicate.

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

const MEASUREMENT_HOST_RE = /^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|clarity\.ms|cloudflareinsights\.com|plausible\.io|shipsolo\.io)\//i;

function addScript(
  id: string,
  src: string,
  attrs: Record<string, string> = {},
  async = true,
) {
  if (!MEASUREMENT_HOST_RE.test(src)) return;
  if (document.querySelector(`script[data-analytics-id="${id}"]`)) return;
  const el = document.createElement("script");
  el.src = src;
  el.async = async;
  el.dataset.analyticsId = id;
  for (const [key, value] of Object.entries(attrs)) {
    if (value) el.setAttribute(key, value);
  }
  document.head.appendChild(el);
}

export default function Analytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTags })
      .analyticsTags;
    if (!tags) return;

    // Google Analytics 4
    if (tags.ga4) {
      const w = window as unknown as {
        dataLayer?: unknown[];
        gtag?: (...args: unknown[]) => void;
      };
      w.dataLayer = w.dataLayer || [];
      w.gtag =
        w.gtag ||
        function gtag(...args: unknown[]) {
          w.dataLayer!.push(args);
        };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      addScript(
        "ga4",
        `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`,
      );
    }

    // Microsoft Clarity
    if (tags.clarity) {
      const w = window as unknown as {
        clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
      };
      w.clarity =
        w.clarity ||
        function clarity(...args: unknown[]) {
          (w.clarity!.q = w.clarity!.q || []).push(args);
        };
      addScript(
        "clarity",
        `https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`,
      );
    }

    // Google Tag Manager
    if (tags.gtm) {
      const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(
        "gtm",
        `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`,
      );
    }

    // Cloudflare Web Analytics beacon
    if (tags.cloudflare) {
      addScript(
        "cloudflare-insights",
        "https://static.cloudflareinsights.com/beacon.min.js",
        {
          "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
        },
        false,
      );
    }

    // Plausible
    const plausibleSrc = tags.plausible?.src;
    if (plausibleSrc) {
      try {
        if (new URL(plausibleSrc).protocol === "https:") {
          addScript("plausible", plausibleSrc, {
            "data-domain": tags.plausible?.domain ?? "",
          });
        }
      } catch {
        // Not a parseable URL: skip the tag rather than load it.
      }
    }
  }, []);

  return null;
}
