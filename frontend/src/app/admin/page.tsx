import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminDashboard } from "@/components/admin/dashboard";

export const metadata: Metadata = { title: { absolute: "Admin panel | FPS Store" } };

export default function AdminHomePage() {
  return (
    <AdminPage permission="dashboard">
      <AdminDashboard />
    </AdminPage>
  );
}
