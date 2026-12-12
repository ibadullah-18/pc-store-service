import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/admin-shell";
import { AdminFilters } from "@/components/admin/filters";

export const metadata: Metadata = { title: "Filtrlər" };

export default function Page() {
  return (
    <AdminPage permission="catalog">
      <AdminFilters />
    </AdminPage>
  );
}
