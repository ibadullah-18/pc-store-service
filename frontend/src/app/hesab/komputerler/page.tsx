import type { Metadata } from "next";
import { DeviceShelf } from "@/components/account/area/devices";

export const metadata: Metadata = { title: "Kompüterlərim" };

export default function DevicesPage() {
  return <DeviceShelf />;
}
