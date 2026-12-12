import type { Metadata } from "next";
import { AccountOverview } from "@/components/account/area/overview";
import { getBranding } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: { absolute: `Hesabım | ${(await getBranding()).storeName}` } };
}

export default function AccountPage() {
  return <AccountOverview />;
}
