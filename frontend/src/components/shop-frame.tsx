import { Suspense, type ReactNode } from "react";
import { getBranding } from "@/lib/api/server";
import { SiteFooter } from "./footer/site-footer";
import { SiteNav, SiteNavLive } from "./nav/site-nav";

/** Storefront chrome: floating navbar, main landmark and footer. The admin panel has its own. */
export async function ShopFrame({ children }: { children: ReactNode }) {
  const settings = await getBranding();
  const brand = { name: settings.storeName, logoUrl: settings.logoUrl };
  return (
    <>
      <Suspense fallback={<SiteNav pathname={null} brand={brand} />}>
        <SiteNavLive brand={brand} />
      </Suspense>
      <main id="esas-mezmun" className="has-nav-offset" tabIndex={-1}>{children}</main>
      <SiteFooter brand={brand} />
    </>
  );
}
