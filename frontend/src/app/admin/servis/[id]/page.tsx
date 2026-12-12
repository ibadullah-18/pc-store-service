import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminRepairView } from "@/components/admin/repairs";

export const metadata: Metadata = { title: "Servis müraciəti" };

export default function Page() {
  return (
    <AdminPage permission="repairs">
      <Suspense>
        <AdminRepairView />
      </Suspense>
    </AdminPage>
  );
}
