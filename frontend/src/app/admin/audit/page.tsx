import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminAudit } from "@/components/admin/audit";

export const metadata: Metadata = { title: "Audit" };

export default function Page() {
  return (
    <AdminPage permission="admin">
      <AdminAudit />
    </AdminPage>
  );
}
