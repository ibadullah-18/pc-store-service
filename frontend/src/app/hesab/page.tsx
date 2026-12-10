import type { Metadata } from "next";
import { AccountOverview } from "@/components/account/area/overview";

export const metadata: Metadata = { title: { absolute: "Hesabım | FPS Store" } };

export default function AccountPage() {
  return <AccountOverview />;
}
