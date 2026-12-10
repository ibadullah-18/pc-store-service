"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import type { BasketLine, Product } from "@/lib/api/types";
import { MAX_QUANTITY } from "@/lib/basket";
import { productKind } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { TrashIcon } from "../icons";
import { ProductVisual } from "../product-visual";

/** Catalog details (photo, stock) for the products in the basket, keyed by id. */
export function useBasketProducts(ids: string[]) {
  const [products, setProducts] = useState<Record<string, Product | null>>({});
  const key = [...ids].sort().join(",");

  useEffect(() => {
    let cancelled = false;
    const missing = key ? key.split(",") : [];
    void Promise.all(missing.map(async (id) => {
      try {
        return [id, await apiFetch<Product>(`/api/catalog/products/${id}`)] as const;
      } catch {
        return [id, null] as const;
      }
    })).then((entries) => {
      if (!cancelled) setProducts(Object.fromEntries(entries));
    });
    return () => { cancelled = true; };
  }, [key]);

  return products;
}

export function LineThumb({ product }: { product: Product | null | undefined }) {
  const image = product?.media?.find((media) => media.type === "image");
  return (
    <div className="line-thumb" aria-hidden="true">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin-provided HTTPS media on any host
        <img src={image.url} alt="" loading="lazy" decoding="async" />
      ) : product ? (
        <ProductVisual kind={productKind(product)} />
      ) : null}
    </div>
  );
}

export function BasketRow({ line, product, busy, onQuantity, onRemove }: {
  line: BasketLine;
  product: Product | null | undefined;
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  const gone = line.name === null;
  const stock = product?.stock ?? null;
  const max = Math.max(1, Math.min(MAX_QUANTITY, stock ?? MAX_QUANTITY));
  const name = line.name ?? product?.name ?? "Satışdan çıxarılmış məhsul";

  let warning: string | null = null;
  if (gone) warning = "Bu məhsul artıq satışda deyil. Sifariş üçün onu səbətdən çıxar.";
  else if (!line.available) {
    warning = stock && stock > 0
      ? `Stokda ${stock} ədəd qalıb. Sayı azalt və ya məhsulu çıxar.`
      : "Bu məhsul stokda qalmayıb. Sifariş üçün onu səbətdən çıxar.";
  }

  return (
    <li className="basket-row" data-unavailable={warning ? true : undefined}>
      <LineThumb product={product} />
      <div className="basket-row__body">
        {gone ? <span className="basket-row__name">{name}</span> : (
          <Link href={`/mehsullar/${line.productId}`} className="basket-row__name">{name}</Link>
        )}
        {line.unitPriceMinor !== null && <span className="basket-row__unit">{formatPrice(line.unitPriceMinor)} / ədəd</span>}
        {warning && <p className="basket-row__warning">{warning}</p>}
        {!line.available && stock !== null && stock > 0 && stock < line.quantity && (
          <button type="button" className="text-link basket-row__fix" disabled={busy} onClick={() => onQuantity(Math.min(stock, MAX_QUANTITY))}>
            {stock} ədədə endir
          </button>
        )}
        {!warning && stock !== null && product?.stockRemainingAlert != null && stock <= product.stockRemainingAlert && (
          <p className="basket-row__low">Son {stock} ədəd</p>
        )}
      </div>

      <div className="basket-row__controls">
        {!gone && (
          <div className="stepper" role="group" aria-label={`${name}: say`}>
            <button type="button" aria-label="Bir ədəd azalt" disabled={busy || line.quantity <= 1}
              onClick={() => onQuantity(line.quantity - 1)}>−</button>
            <output aria-live="polite">{line.quantity}</output>
            <button type="button" aria-label="Bir ədəd artır" disabled={busy || line.quantity >= max}
              onClick={() => onQuantity(line.quantity + 1)}>+</button>
          </div>
        )}
        <span className="price basket-row__total">{line.lineTotalMinor !== null ? formatPrice(line.lineTotalMinor) : "–"}</span>
        <button type="button" className="icon-button basket-row__remove" aria-label={`${name} səbətdən çıxar`} disabled={busy} onClick={onRemove}>
          <TrashIcon />
        </button>
      </div>
    </li>
  );
}

/** Subtotal, discount and total, shared by the basket and checkout. */
export function PriceSummary({ subtotal, discount, total, discountLabel }: {
  subtotal: number;
  discount: number;
  total: number;
  discountLabel?: string | null;
}) {
  return (
    <dl className="price-summary">
      <div><dt>Məhsullar</dt><dd className="price">{formatPrice(subtotal)}</dd></div>
      {discount > 0 && (
        <div className="price-summary__discount">
          <dt>Endirim{discountLabel ? ` · ${discountLabel}` : ""}</dt>
          <dd className="price">−{formatPrice(discount)}</dd>
        </div>
      )}
      <div className="price-summary__total"><dt>Yekun</dt><dd className="price">{formatPrice(total)}</dd></div>
    </dl>
  );
}
