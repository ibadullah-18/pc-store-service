import type { Metadata } from "next";
import { OrderList } from "@/components/account/area/orders";

export const metadata: Metadata = { title: "Sifarişlər" };

export default function OrdersPage() {
  return <OrderList />;
}
