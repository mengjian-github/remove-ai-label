import type { ReactNode } from "react";
import type { SiteConfig, Route } from "@/lib/site-config";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";

export function SiteChrome({
  children,
  activePath,
  config,
}: {
  children: ReactNode;
  activePath?: Route;
  config?: SiteConfig;
}) {
  return (
    <>
      <SiteHeader activePath={activePath} config={config} />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
