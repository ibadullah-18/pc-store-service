import type { Metadata, Viewport } from "next";
import { Manrope, Unbounded } from "next/font/google";
import type { ReactNode } from "react";
import { getBranding } from "@/lib/api/server";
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

/** Store name and favicon come from the admin's site settings (cached for about a minute). */
export async function generateMetadata(): Promise<Metadata> {
  const { storeName, faviconUrl } = await getBranding();
  return {
    title: { default: `${storeName} — oyun kompüterləri, hissələr və təmir`, template: `%s | ${storeName}` },
    description: "Oyun kompüterləri, ehtiyat hissələri və aksesuarlar. Uyğunluğu yoxlanmış PC yığımı, kompüter təmiri, ödəniş təhvildə nağd.",
    applicationName: storeName,
    icons: faviconUrl ? { icon: faviconUrl, apple: faviconUrl } : undefined,
  };
}

export const viewport: Viewport = { themeColor: "#0f1320" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="az" className={`${unbounded.variable} ${manrope.variable}`}>
      <body>{children}</body>
    </html>
  );
}
