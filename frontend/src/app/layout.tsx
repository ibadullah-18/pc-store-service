import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

// Archivo's width axis gives headlines their expanded, hardware-label voice
// while body copy stays at normal width in the same family.
const archivo = Archivo({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "KomputerServis", template: "%s | KomputerServis" },
  description: "Kompüter, ehtiyat hissəsi və aksesuar mağazası, PC yığımı və kompüter təmiri. Ödəniş nağd.",
};

export const viewport: Viewport = { themeColor: "#0e1c33" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="az" className={archivo.variable}>
      <body>
        <SiteHeader />
        <main id="esas-mezmun" tabIndex={-1}>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
