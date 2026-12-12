import type { Metadata } from "next";
import { Suspense } from "react";
import { RepairView } from "@/components/account/area/repairs";

export const metadata: Metadata = { title: "Servis müraciəti" };

export default function RepairPage() {
  return (
    <Suspense>
      <RepairView />
    </Suspense>
  );
}
