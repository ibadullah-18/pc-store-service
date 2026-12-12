import type { Metadata } from "next";
import { RepairList } from "@/components/account/area/repairs";

export const metadata: Metadata = { title: "Servis" };

export default function RepairsPage() {
  return <RepairList />;
}
