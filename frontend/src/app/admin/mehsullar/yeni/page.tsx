import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { NewProduct } from "@/components/admin/product-editor";

export const metadata: Metadata = { title: "Yeni məhsul" };

export default function Page() {
  return (
    <AdminPage permission="catalog">
      <NewProduct />
    </AdminPage>
  );
}
