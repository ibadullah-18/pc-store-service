import type { Metadata } from "next";
import { BasketView } from "@/components/basket/basket-view";

export const metadata: Metadata = { title: "Səbət", robots: { index: false } };

export default function BasketPage() {
  return (
    <div className="shell basket-page">
      <header className="page-head">
        <h1>Səbət</h1>
      </header>
      <BasketView />
    </div>
  );
}
