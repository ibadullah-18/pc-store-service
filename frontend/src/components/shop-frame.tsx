import { Suspense, type ReactNode } from "react";
import { SiteFooter } from "./footer/site-footer";
import { SiteNav, SiteNavLive } from "./nav/site-nav";

/** Storefront chrome: floating navbar, main landmark and footer. The admin panel has its own. */
export function ShopFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={<SiteNav pathname={null} />}>
        <SiteNavLive />
      </Suspense>
      <main id="esas-mezmun" className="has-nav-offset" tabIndex={-1}>{children}</main>
      <SiteFooter />
    </>
  );
}
