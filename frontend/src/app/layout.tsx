import type { Metadata, Viewport } from "next";
import { Manrope, Unbounded } from "next/font/google";
import { Suspense, type ReactNode } from "react";
import { SiteFooter } from "@/components/footer/site-footer";
import { SiteNav, SiteNavLive } from "@/components/nav/site-nav";
import "./globals.css";

// Unbounded's wide, rounded geometry carries headlines; Manrope keeps body
// copy, prices and counters compact and legible.
const unbounded = Unbounded({
  subsets: ["latin", "latin-ext"],
  variable: "--font-unbounded",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "FPS Store — oyun kompüterləri, hissələr və təmir", template: "%s | FPS Store" },
  description: "Oyun kompüterləri, ehtiyat hissələri və aksesuarlar. Uyğunluğu yoxlanmış PC yığımı, kompüter təmiri, ödəniş təhvildə nağd.",
  applicationName: "FPS Store",
};

export const viewport: Viewport = { themeColor: "#0f1320" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="az" className={`${unbounded.variable} ${manrope.variable}`}>
      <body>
        <Suspense fallback={<SiteNav pathname={null} />}>
          <SiteNavLive />
        </Suspense>
        <main id="esas-mezmun" className="has-nav-offset" tabIndex={-1}>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
