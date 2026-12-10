import type { Metadata } from "next";
import { AddressBook } from "@/components/account/area/addresses";

export const metadata: Metadata = { title: "Ünvanlar" };

export default function AddressesPage() {
  return <AddressBook />;
}
