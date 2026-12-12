import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPage } from "@/components/admin/admin-shell";
import { EditProduct } from "@/components/admin/product-editor";

export const metadata: Metadata = { title: "Məhsul" };

export default function Page() {
  return (
    <AdminPage permission="catalog">
      <Suspense><EditProduct /></Suspense>
    </AdminPage>
  );
}
