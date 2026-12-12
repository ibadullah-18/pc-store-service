import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminSitePages } from "@/components/admin/site-pages";

export const metadata: Metadata = { title: "Səhifələr" };

export default function Page() {
  return (
    <AdminPage permission="site-content">
      <AdminSitePages />
    </AdminPage>
  );
}
