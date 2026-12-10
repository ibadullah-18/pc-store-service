import type { Metadata, Viewport } from "next";
import { Anybody, Onest } from "next/font/google";
import { Suspense, type ReactNode } from "react";
import { SiteFooter } from "@/components/footer/site-footer";
import { SiteNav, SiteNavLive } from "@/components/nav/site-nav";
import "./globals.css";

// Anybody's width axis (50–150) carries the brand: ultra-wide headlines,
// condensed overlay-style numbers. Onest keeps body copy calm and legible.
const anybody = Anybody({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-anybody",
  display: "swap",
});

const onest = Onest({
  subsets: ["latin", "latin-ext"],
  variable: "--font-onest",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "FPS Store — oyun kompüterləri, hissələr və təmir", template: "%s | FPS Store" },
  description: "Oyun kompüterləri, ehtiyat hissələri və aksesuarlar. Uyğunluğu yoxlanmış PC yığımı, kompüter təmiri, ödəniş təhvildə nağd.",
  applicationName: "FPS Store",
};

export const viewport: Viewport = { themeColor: "#0a1124" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="az" className={`${anybody.variable} ${onest.variable}`}>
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
