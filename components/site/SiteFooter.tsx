import Link from "next/link";
import siteConfig from "@/lib/site-config.json";

export default function SiteFooter() {
  return (
    <footer className="rm-footer">
      <div className="rm-shell rm-footer-cols">
        <div className="rm-footer-brand">
          <span className="rm-brand rm-brand-static">{siteConfig.brandName}</span>
          <p>{siteConfig.footerNote}</p>
        </div>
        {siteConfig.footerGroups.map((group) => (
          <nav key={group.title} className="rm-footer-group" aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  {link.href.startsWith("/api/") ? (
                    <a href={link.href} data-shipsite-billing-portal>{link.label}</a>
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
        <p>© {new Date().getFullYear()} {siteConfig.brandName}. Photos are processed on your own device.</p>
      </div>
    </footer>
  );
}
