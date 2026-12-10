import type { Metadata } from "next";
import { CheckoutView } from "@/components/basket/checkout-view";

export const metadata: Metadata = { title: "Sifarişi rəsmiləşdir", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="shell basket-page">
      <header className="page-head">
        <h1>Sifarişi rəsmiləşdir</h1>
      </header>
      <CheckoutView />
    </div>
  );
}
