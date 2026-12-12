import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderView } from "@/components/account/area/orders";

export const metadata: Metadata = { title: "Sifariş" };

export default function OrderPage() {
  return (
    <Suspense>
      <OrderView />
    </Suspense>
  );
}
