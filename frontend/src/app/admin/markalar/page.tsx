import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminBrands } from "@/components/admin/brands";

export const metadata: Metadata = { title: "Markalar" };

export default function Page() {
  return (
    <AdminPage permission="catalog">
      <AdminBrands />
    </AdminPage>
  );
}
