import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AccountShell } from "@/components/account/area/account-shell";
import { getBranding } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const { storeName } = await getBranding();
  return { title: { default: "Hesabım", template: `%s | Hesabım | ${storeName}` }, robots: { index: false } };
}

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
