import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminSiteSettings } from "@/components/admin/site-settings";

export const metadata: Metadata = { title: "Sayt ayarları" };

export default function Page() {
  return (
    <AdminPage permission="site-content">
      <AdminSiteSettings />
    </AdminPage>
  );
}
