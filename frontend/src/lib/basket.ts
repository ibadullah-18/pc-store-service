"use client";

import { ApiRequestError, apiFetch } from "./api/client";
import type { Basket, BasketLine } from "./api/types";
import { formatPrice } from "./format";

/** Result of POST /api/basket/quote: the basket priced with an optional promo code. */
export type BasketQuote = {
  version: number;
  items: BasketLine[];
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
  promotionTitle: string | null;
};

export const BASKET_EVENT = "basket:changed";
const PROMO_KEY = "fps-store:promo";
const SEEN_KEY = "fps-store:basket-seen";

export const MAX_QUANTITY = 20;

export const storedPromo = () => sessionStorage.getItem(PROMO_KEY);
export function storePromo(code: string | null) {
  if (code) sessionStorage.setItem(PROMO_KEY, code);
  else sessionStorage.removeItem(PROMO_KEY);
}

/** Sends the whole basket with its version; the caller reloads on a 409. */
export async function saveBasket(version: number, items: { productId: string; quantity: number }[]) {
  const basket = await apiFetch<Basket>("/api/basket", { method: "PUT", body: JSON.stringify({ version, items }) });
  window.dispatchEvent(new Event(BASKET_EVENT));
  return basket;
}

export type QuoteResult =
  | { kind: "ok"; quote: BasketQuote }
  | { kind: "promo-unavailable" }
  | { kind: "basket-unavailable" };

export async function quoteBasket(promoCode: string | null): Promise<QuoteResult> {
  try {
    const quote = await apiFetch<BasketQuote>("/api/basket/quote", {
      method: "POST",
      body: JSON.stringify({ promoCode: promoCode || null }),
    });
    return { kind: "ok", quote };
  } catch (error) {
    if (error instanceof ApiRequestError && error.detail.status === 409) {
      return { kind: error.detail.code === "promo-unavailable" ? "promo-unavailable" : "basket-unavailable" };
    }
    throw error;
  }
}

/**
 * Compares the basket with what the customer saw last time in this tab and
 * describes what changed, so a new price or a sold-out item is never silent.
 */
export function basketChanges(basket: Basket): string[] {
  let seen: Record<string, { price: number | null; available: boolean }> = {};
  try {
    seen = JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? "{}");
  } catch {
    // A damaged snapshot only means nothing is compared this time.
  }

  const changes: string[] = [];
  for (const line of basket.items) {
    const before = seen[line.productId];
    if (!before) continue;
    const name = line.name ?? "Bir məhsul";
    if (before.price !== null && line.unitPriceMinor !== null && before.price !== line.unitPriceMinor) {
      changes.push(`${name}: qiymət ${formatPrice(before.price)}-dan ${formatPrice(line.unitPriceMinor)}-a dəyişdi.`);
    }
    if (before.available && !line.available) {
      changes.push(line.name ? `${name}: seçdiyin say qədər stok qalmayıb.` : "Səbətdəki bir məhsul artıq satışda deyil.");
    }
  }

  sessionStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(
    basket.items.map((line) => [line.productId, { price: line.unitPriceMinor, available: line.available }]),
  )));
  return changes;
}

export const lineCount = (basket: Pick<Basket, "items">) => basket.items.reduce((sum, line) => sum + line.quantity, 0);
