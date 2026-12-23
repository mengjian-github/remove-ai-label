import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { SiteEvents } from "@/components/SiteEvents";
import Analytics from "@/components/site/Analytics";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://remove-ai-label.net").replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "%s", template: "%s | Remove AI Label" },
  openGraph: { type: "website", siteName: "Remove AI Label", url: siteUrl },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="rm-skip" href="#main">
          Skip to content
        </a>
        {children}
        <SiteEvents />
        <Analytics />
      </body>
    </html>
  );
}
