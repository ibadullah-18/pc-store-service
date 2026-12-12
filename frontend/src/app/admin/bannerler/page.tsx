import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminBanners } from "@/components/admin/banners";

export const metadata: Metadata = { title: "Bannerlər" };

export default function Page() {
  return (
    <AdminPage permission="marketing">
      <AdminBanners />
    </AdminPage>
  );
}
