"use client";

import Link from "next/link";
import { useId, useState } from "react";
import siteConfig from "@/lib/site-config.json";
import { AccountArea } from "@/components/AccountArea";

export default function SiteHeader({ activePath }: { activePath?: string }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const links = siteConfig.nav;

  return (
    <header className="rm-header">
      <div className="rm-shell rm-header-row">
        <Link href="/" className="rm-brand" aria-label={siteConfig.brandName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={siteConfig.brandLogo} alt="" width={30} height={30} />
          <span>{siteConfig.brandName}</span>
        </Link>
        <nav className="rm-nav" aria-label="Main">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={activePath === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <AccountArea className="rm-header-actions" />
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
            <Link key={link.href} href={link.href} aria-current={activePath === link.href ? "page" : undefined} onClick={() => setOpen(false)}>
              {link.label}
            </Link>
          ))}
          <Link href="/contact/" onClick={() => setOpen(false)}>Contact</Link>
          <AccountArea layout="list" />
        </nav>
      ) : null}
    </header>
  );
}
