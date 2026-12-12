import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AccountShell } from "@/components/account/area/account-shell";

export const metadata: Metadata = {
  title: { default: "Hesabım", template: "%s | Hesabım | FPS Store" },
  robots: { index: false },
};

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
