import Link from "next/link";
import type { Product } from "@/lib/api/types";
import { categoryLabel, productKind, stockText } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { AddToBasket } from "./add-to-basket";
import { ProductVisual } from "./product-visual";

export function ProductCard({ product, brandName }: { product: Product; brandName?: string }) {
  const image = product.media?.find((item) => item.type === "image");
  const stock = stockText(product);
  const href = `/mehsullar/${product.id}`;

  return (
    <article className="product-card">
      <Link href={href} className="product-card__visual" tabIndex={-1} aria-hidden="true">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin-provided HTTPS media on any host
          <img src={image.url} alt="" loading="lazy" decoding="async" />
        ) : (
          <ProductVisual kind={productKind(product)} />
        )}
      </Link>
      <div className="product-card__body">
        <p className="product-card__meta">
          {product.brand ? <span className="product-card__brand">{brandName ?? product.brand}</span> : null}
          <span>{categoryLabel(product.category)}</span>
        </p>
        <h3 className="product-card__name"><Link href={href}>{product.name}</Link></h3>
        <div className="product-card__foot">
          <div>
            <p className="price product-card__price">{formatPrice(product.priceMinor)}</p>
            <p className={`stock stock--${stock.tone}`}>{stock.text}</p>
          </div>
          <AddToBasket productId={product.id} productName={product.name} inStock={product.stock > 0} compact />
        </div>
      </div>
    </article>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="product-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="product-card product-card--skeleton">
          <div className="product-card__visual skeleton" />
          <div className="product-card__body">
            <div className="skeleton" style={{ height: 12, width: "40%" }} />
            <div className="skeleton" style={{ height: 18, width: "85%", marginTop: 10 }} />
            <div className="skeleton" style={{ height: 22, width: "45%", marginTop: 22 }} />
          </div>
        </div>
      ))}
    </div>
  );
}
