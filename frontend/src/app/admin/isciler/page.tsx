import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminStaff } from "@/components/admin/staff";

export const metadata: Metadata = { title: "İşçilər" };

export default function Page() {
  return (
    <AdminPage permission="admin">
      <AdminStaff />
    </AdminPage>
  );
}
