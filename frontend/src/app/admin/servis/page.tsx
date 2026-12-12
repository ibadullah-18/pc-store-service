import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminRepairList } from "@/components/admin/repairs";

export const metadata: Metadata = { title: "Servis" };

export default function Page() {
  return (
    <AdminPage permission="repairs">
      <AdminRepairList />
    </AdminPage>
  );
}
