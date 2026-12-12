import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminProductList } from "@/components/admin/products";

export const metadata: Metadata = { title: "Məhsullar" };

export default function Page() {
  return (
    <AdminPage permission="catalog">
      <AdminProductList />
    </AdminPage>
  );
}
