"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useId, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import siteConfig, { normalizeRoutePath } from "@/lib/site-config";

function isCurrent(active: string | undefined, href: string): boolean {
  if (!active) return false;
  return normalizeRoutePath(active) === normalizeRoutePath(href);
}

/**
 * The site's header: brand on the left, the page links grouped beside it and
 * the primary action at the right end. It reads the current path itself, so a
 * page never has to pass one for `aria-current` to be right.
 */
export function SiteHeader({
  config = siteConfig,
  locales,
  currentLocale,
  currentPath,
}: {
  config?: SiteConfig;
  locales?: unknown[];
  currentLocale?: string;
  currentPath?: string;
} = {}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  // `usePathname` is the source of truth; `currentPath` is an optional
  // override a page may pass (e.g. a static export of one locale).
  const active = currentPath ?? pathname ?? "/";
  const links = config.nav;
  const localeCount = Array.isArray(locales) ? locales.length : 0;
  const localeLabel = typeof currentLocale === "string" ? currentLocale : "";

  return (
    <header
      className="rm-header"
      data-locale={localeLabel || undefined}
      data-locales={localeCount || undefined}
    >
      <div className="rm-shell rm-header-row">
        <Link href="/" className="rm-brand" aria-label={config.brandName}>
          {config.brandLogo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={config.brandLogo} alt="" width={30} height={30} />
          ) : null}
          <span>{config.brandName}</span>
        </Link>
        <nav className="rm-nav" aria-label="Main">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isCurrent(active, link.href) ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          className="rm-menu-btn"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>
      {open ? (
        <nav id={menuId} className="rm-mobile-nav" aria-label="Main menu">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isCurrent(active, link.href) ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          <Link href="/contact/" onClick={() => setOpen(false)}>
            Contact
          </Link>
        </nav>
      ) : null}
    </header>
  );
}

/** The site's footer: brand and note, then every link group. */
export function SiteFooter({ config = siteConfig }: { config?: SiteConfig } = {}) {
  return (
    <footer className="rm-footer">
      <div className="rm-shell rm-footer-cols">
        <div className="rm-footer-brand">
          <span className="rm-brand rm-brand-static">{config.brandName}</span>
          <p>{config.footerNote}</p>
        </div>
        {config.footerGroups.map((group) => (
          <nav key={group.title} className="rm-footer-group" aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  {link.href.startsWith("/api/") ? (
                    <a href={link.href} data-shipsite-billing-portal>
                      {link.label}
                    </a>
                  ) : (
                    <Link href={link.href}>{link.label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="rm-shell rm-footer-small">
        <p>
          © {new Date().getFullYear()} {config.brandName}. Photos are processed
          on your own device.
        </p>
      </div>
    </footer>
  );
}

/** The page shell: header, the page's own main region, footer. */
export default function SiteChrome(props: {
  children: ReactNode;
  activePath?: string;
  config?: SiteConfig;
  description?: string;
}) {
  const { children, activePath, config = siteConfig } = props;
  return (
    <>
      <SiteHeader config={config} currentPath={activePath} />
      <main id="main">{children}</main>
      <SiteFooter config={config} />
    </>
  );
}
