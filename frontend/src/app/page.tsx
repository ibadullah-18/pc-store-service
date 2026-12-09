import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ProductGrid, type Product } from "./product-grid";

async function loadProducts(): Promise<Product[] | null> {
  try {
    const api = process.env.STORE_API_URL ?? "http://127.0.0.1:51994";
    const response = await fetch(new URL("/api/catalog/products?pageSize=24", api), {
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw new Error("Catalog unavailable");

    const { items }: { items: Product[] } = await response.json();
    return items;
  } catch {
    return null;
  }
}

async function Catalog() {
  const products = await loadProducts();
  return products
    ? <ProductGrid products={products} />
    : <p className="notice">Kataloq hazırda əlçatan deyil. Bir az sonra yenidən baxın.</p>;
}

export default function Home() {
  return (
    <>
      <header className="site-header">
        <div className="shell header-content">
          <Link className="wordmark" href="/" aria-label="KomputerServis, ana səhifə">
            <span className="brand-mark" aria-hidden="true">K</span>
            Komputer<span>Servis</span>
          </Link>
          <nav aria-label="Əsas naviqasiya">
            <a href="#kataloq">Məhsullar</a>
            <a href="#servis">Servis</a>
          </nav>
        </div>
      </header>

      <main className="shell main-content">
        <section className="hero" aria-labelledby="home-title">
          <div className="hero-art">
            <Image src="/home-hero.webp" alt="Qara korpuslu masaüstü kompüter" fill preload sizes="(max-width: 700px) 100vw, 55vw" />
          </div>
          <div className="hero-copy">
            <h1 id="home-title">Kompüterlər və ehtiyat hissələri<span>.</span></h1>
            <p>Hazır kompüter, yeni aksesuar və təmir xidməti.</p>
            <a className="primary-link" href="#kataloq">Məhsullara bax <span aria-hidden="true">↗</span></a>
          </div>
        </section>

        <section id="kataloq" className="catalog" aria-labelledby="catalog-title">
          <h2 id="catalog-title">Məhsullar</h2>
          <Suspense fallback={<p className="notice" aria-live="polite">Məhsullar yüklənir…</p>}>
            <Catalog />
          </Suspense>
        </section>

        <section id="servis" className="service" aria-labelledby="service-title">
          <h2 id="service-title">Kompüter təmiri</h2>
          <p>Noutbuk və masaüstü kompüterlərin diaqnostikası, təmiri və hissələrinin dəyişdirilməsi.</p>
        </section>
      </main>

      <footer className="site-footer"><div className="shell">KomputerServis</div></footer>
    </>
  );
}
