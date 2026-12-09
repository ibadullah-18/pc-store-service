"use client";

import { useState } from "react";

export type Product = {
  id: string;
  sku: string;
  name: string;
  category: string;
  description: string | null;
  priceMinor: number;
  stock: number;
};

const categories = [
  { id: "all", label: "Hamısı" },
  { id: "computer", label: "Kompüterlər" },
  { id: "component", label: "Ehtiyat hissələri" },
  { id: "accessory", label: "Aksesuarlar" },
];

const price = new Intl.NumberFormat("az-AZ", {
  style: "currency",
  currency: "AZN",
  maximumFractionDigits: 2,
});

export function ProductGrid({ products }: { products: Product[] }) {
  const [category, setCategory] = useState("all");
  const visible = category === "all" ? products : products.filter((product) => product.category === category);

  return (
    <>
      <div className="catalog-filters" role="group" aria-label="Məhsul kateqoriyası">
        {categories.map((item) => (
          <button key={item.id} type="button" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p role="status" className="notice">Bu kateqoriyada məhsul yoxdur.</p>
      ) : (
        <ul className="product-grid">
          {visible.map((product) => (
            <li key={product.id} className="product-card">
              <div className={`product-visual product-visual--${product.category}`} aria-hidden="true">
                <span className="product-object" />
              </div>
              <div className="product-info">
                <p className="product-category">{categories.find((item) => item.id === product.category)?.label}</p>
                <h3>{product.name}</h3>
                {product.description && <p className="product-description">{product.description}</p>}
                <div className="product-meta">
                  <strong>{price.format(product.priceMinor / 100)}</strong>
                  <span className={product.stock > 0 && product.stock <= 2 ? "stock stock-low" : "stock"}>
                    {product.stock === 0 ? "Stokda yoxdur" : product.stock <= 2 ? `${product.stock} ədəd qalıb` : "Stokda var"}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
