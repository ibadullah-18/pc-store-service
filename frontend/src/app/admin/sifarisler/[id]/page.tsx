import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminOrderView } from "@/components/admin/orders";

export const metadata: Metadata = { title: "Sifariş" };

export default function Page() {
  return (
    <AdminPage permission="orders">
      <Suspense>
        <AdminOrderView />
      </Suspense>
    </AdminPage>
  );
}
