import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminCampaigns } from "@/components/admin/campaigns";

export const metadata: Metadata = { title: "Kampaniyalar" };

export default function Page() {
  return (
    <AdminPage permission="marketing">
      <AdminCampaigns />
    </AdminPage>
  );
}
