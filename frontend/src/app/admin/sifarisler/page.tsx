import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminOrderList } from "@/components/admin/orders";

export const metadata: Metadata = { title: "Sifarişlər" };

export default function Page() {
  return (
    <AdminPage permission="orders">
      <AdminOrderList />
    </AdminPage>
  );
}
