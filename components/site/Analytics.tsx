"use client";

import { useEffect } from "react";

// The site's own analytics loader: it renders nothing and appends the tags
// the owner connected on the production build only, so previews and local runs
// never report. No <script> in authored JSX.
//
// The owner's values come from the deployment environment (owner-accounts.md):
//   ANALYTICS_PLAUSIBLE_SCRIPT — the loader URL, always present when connected.
//   ANALYTICS_PLAUSIBLE_DOMAIN — the site domain the beacon reports.
//   ADS_* / ADSENSE_*          — the ad slot's client id and data attributes,
//                                 when the owner connected advertising.
type Tag = { src: string; id?: string; domain?: string; attrs?: Record<string, string> };

export default function Analytics() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    const env = process.env as Record<string, string | undefined>;
    const tags: Tag[] = [];

    const plausible = env.ANALYTICS_PLAUSIBLE_SCRIPT;
    if (plausible && /^https:\/\//.test(plausible)) {
      tags.push({
        src: plausible,
        id: "plausible",
        domain: env.ANALYTICS_PLAUSIBLE_DOMAIN,
      });
    }

    const adsense = env.ADSENSE_CLIENT;
    if (adsense && /^ca-pub-/.test(adsense)) {
      tags.push({
        src: "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + adsense,
        id: "adsbygoogle",
        attrs: Object.fromEntries(
          Object.entries(env)
            .filter(([k]) => k.startsWith("ADSENSE_ATTR_") && k !== "ADSENSE_ATTR_SRC")
            .map(([k, v]) => [k.slice("ADSENSE_ATTR_".length).toLowerCase(), v ?? ""]),
        ),
      });
    }

    const adZone = env.ADS_SCRIPT_URL;
    if (adZone && /^https:\/\//.test(adZone)) {
      tags.push({ src: adZone, id: "ad-zone" });
    }

    for (const tag of tags) {
      const existing = tag.id
        ? document.querySelector<HTMLScriptElement>(`script[data-analytics-id="${tag.id}"]`)
        : document.querySelector<HTMLScriptElement>(`script[src="${tag.src}"]`);
      if (existing) continue;
      const el = document.createElement("script");
      el.src = tag.src;
      el.defer = true;
      if (tag.id) el.dataset.analyticsId = tag.id;
      if (tag.domain) el.dataset.domain = tag.domain;
      if (tag.attrs) {
        for (const [k, v] of Object.entries(tag.attrs)) {
          if (v) el.setAttribute(k, v);
        }
      }
      document.head.appendChild(el);
    }
  }, []);

  return null;
}
