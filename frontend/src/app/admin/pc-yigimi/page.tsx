import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminPcBuilds } from "@/components/admin/pc-builds";

export const metadata: Metadata = { title: "PC yığımı" };

export default function Page() {
  return (
    <AdminPage permission="catalog">
      <AdminPcBuilds />
    </AdminPage>
  );
}
