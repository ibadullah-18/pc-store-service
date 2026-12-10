import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { BannerStage } from "@/components/banner-stage";
import { BuildTeaser } from "@/components/build-teaser";
import { ProductCard, ProductGridSkeleton } from "@/components/product-card";
import { ProductVisual } from "@/components/product-visual";
import { listBanners, listBrands, listProducts } from "@/lib/api/server";
import { categories, type ProductKind } from "@/lib/catalog";

const categoryArt: Record<string, ProductKind> = { computer: "desktop", component: "gpu", accessory: "keyboard" };

export default function Home() {
  return (
    <>
      <Suspense fallback={<HeroFallback />}>
        <HomeHero />
      </Suspense>

      <section className="shell home-section" aria-labelledby="categories-title">
        <h2 id="categories-title" className="visually-hidden">Kateqoriyalar</h2>
        <ul className="category-tiles">
          {categories.map((category) => (
            <li key={category.id}>
              <Link href={`/mehsullar?kateqoriya=${category.id}`} className="category-tile">
                <span className="category-tile__text">
                  <span className="category-tile__name">{category.label}</span>
                  <span className="category-tile__blurb">{category.blurb}</span>
                </span>
                <ProductVisual kind={categoryArt[category.id]} className="category-tile__art" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="shell home-section" aria-labelledby="shelf-title">
        <div className="section-head">
          <h2 id="shelf-title">Kataloqdan</h2>
          <Link href="/mehsullar" className="text-link">Bütün məhsullar</Link>
        </div>
        <Suspense fallback={<ProductGridSkeleton count={8} />}>
          <ProductShelf />
        </Suspense>
      </section>

      <div className="shell home-section">
        <BuildTeaser />
      </div>

      <section className="shell home-section service-panel" aria-labelledby="service-title">
        <div className="service-panel__copy">
          <h2 id="service-title">Kompüter təmiri</h2>
          <p className="lede">
            Noutbuk və masaüstü kompüterlərin diaqnostikası, təmiri və hissə dəyişimi. Müraciəti saytdan aç,
            gedişatı hesabında izlə.
          </p>
          <div className="service-panel__actions">
            <Link href="/servis/yeni" className="button button--navy">Təmirə müraciət et</Link>
            <Link href="/servis" className="text-link">Servis necə işləyir</Link>
          </div>
        </div>
        <ol className="service-steps">
          <li><strong>Cihazını seç</strong><span>Hesabında saxladığın kompüteri seç və ya məlumatını yaz.</span></li>
          <li><strong>Problemi təsvir et</strong><span>Köməkçi ilkin sualları verir, istəsən dərhal ustaya ötürülür.</span></li>
          <li><strong>Diaqnostika</strong><span>Usta cihazı yoxlayır, qiyməti və müddəti bildirir.</span></li>
          <li><strong>Təmir və təhvil</strong><span>Status hesabında yenilənir, ödəniş təhvildə nağd.</span></li>
        </ol>
      </section>
    </>
  );
}

async function HomeHero() {
  const banners = await listBanners();
  if (banners.ok && banners.data.length > 0) {
    return <div className="shell home-hero-wrap"><BannerStage banners={banners.data} /></div>;
  }
  return <HeroFallback />;
}

/** Brand hero shown while banners load and whenever no campaign is active. */
function HeroFallback() {
  return (
    <div className="shell home-hero-wrap">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__copy">
          <h1 id="hero-title" className="hero__title">Kompüter al, yığ, təmir etdir.</h1>
          <p className="hero__text">
            Hazır kompüterlər, ehtiyat hissələri və aksesuarlar. Qiymət və stok birbaşa anbardan, ödəniş təhvildə nağd.
          </p>
          <div className="hero__actions">
            <Link href="/mehsullar" className="button button--signal">Məhsullara bax</Link>
            <Link href="/pc-yig" className="button button--ghost">PC yığ</Link>
          </div>
        </div>
        <div className="hero__art">
          <Image src="/home-hero.webp" alt="Qara korpuslu masaüstü kompüter" fill preload sizes="(max-width: 760px) 100vw, 50vw" />
        </div>
      </section>
    </div>
  );
}

async function ProductShelf() {
  const [products, brands] = await Promise.all([listProducts({ pageSize: 8 }), listBrands()]);
  if (!products.ok) {
    return (
      <div className="state state--error" role="alert">
        <h3>Kataloq hazırda yüklənmədi</h3>
        <p>Server cavab vermədi. Səhifəni bir az sonra yeniləyin.</p>
      </div>
    );
  }
  if (products.data.items.length === 0) {
    return (
      <div className="state">
        <h3>Kataloq hələ boşdur</h3>
        <p>Məhsullar dərc olunanda burada görünəcək. Bu arada təmir xidmətinə müraciət edə bilərsiniz.</p>
      </div>
    );
  }
  const names = new Map(brands.ok ? brands.data.map((brand) => [brand.slug, brand.name]) : []);
  return (
    <div className="product-grid">
      {products.data.items.map((product) => (
        <ProductCard key={product.id} product={product} brandName={product.brand ? names.get(product.brand) : undefined} />
      ))}
    </div>
  );
}
