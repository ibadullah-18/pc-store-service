import Link from "next/link";
import { Suspense } from "react";
import { BannerStage } from "@/components/banner-stage";
import { HeroStage } from "@/components/home/hero-stage";
import { ProductRail } from "@/components/home/product-rail";
import { Reveal } from "@/components/home/reveal";
import { ProductCard } from "@/components/product-card";
import { ProductVisual } from "@/components/product-visual";
import { listBanners, listBrands, listProducts } from "@/lib/api/server";
import { categories, type ProductKind } from "@/lib/catalog";

const tileArt: Record<string, ProductKind> = { computer: "desktop", component: "gpu", accessory: "keyboard" };

export default function Home() {
  return (
    <div className="home">
      <HeroStage />

      <section className="shelf" aria-labelledby="shelf-title">
        <div className="shell">
          <ul className="facts" aria-label="Necə işləyirik">
            <li><strong>Ödəniş təhvildə</strong><span>Yalnız nağd, məhsulu əlinə alanda.</span></li>
            <li><strong>Uyğunluq yoxlaması</strong><span>Hər yığımda soket, RAM və güc yoxlanılır.</span></li>
            <li><strong>Status hesabında</strong><span>Sifariş və təmirin gedişatını izlə.</span></li>
          </ul>

          <div className="section-head">
            <h2 id="shelf-title">Rəfdə nə var</h2>
            <Link href="/mehsullar" className="text-link">Bütün kataloq</Link>
          </div>

          <ul className="bento">
            {categories.map((category, index) => (
              <li key={category.id} className={index === 0 ? "bento__item bento__item--lead" : "bento__item"}>
                <Link href={`/mehsullar?kateqoriya=${category.id}`} className="bento__card">
                  <span className="bento__text">
                    <span className="bento__name">{category.label}</span>
                    <span className="bento__blurb">{category.blurb}</span>
                  </span>
                  <ProductVisual kind={tileArt[category.id]} className="bento__art" />
                  <span className="bento__go" aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <Suspense fallback={null}>
            <Campaigns />
          </Suspense>

          <div className="section-head section-head--rail">
            <h2>Kataloqdan</h2>
          </div>
          <Suspense fallback={<RailSkeleton />}>
            <CatalogRail />
          </Suspense>
        </div>
      </section>

      <section className="service" aria-labelledby="service-title">
        <div className="shell service__grid">
          <div className="service__copy">
            <h2 id="service-title" className="service__title">Təmir də bizdədir.</h2>
            <p className="service__text">
              Noutbuk və masaüstü kompüterlərin diaqnostikası, təmiri və hissə dəyişimi. Müraciəti saytdan aç,
              usta ilə yazış, statusu hesabında izlə.
            </p>
            <div className="service__actions">
              <Link href="/servis/yeni" className="button button--signal">Təmirə müraciət et</Link>
              <Link href="/servis" className="button button--glass">Servis necə işləyir</Link>
            </div>
          </div>
          <Reveal as="ol" className="timeline">
            <li><strong>Cihazını seç</strong><span>Hesabında saxladığın kompüteri seç və ya məlumatını yaz.</span></li>
            <li><strong>Problemi təsvir et</strong><span>Köməkçi ilkin sualları verir. İstəsən dərhal ustaya ötürülür.</span></li>
            <li><strong>Diaqnostika</strong><span>Usta cihazı yoxlayır, qiyməti və müddəti bildirir.</span></li>
            <li><strong>Təmir və təhvil</strong><span>Status hesabında yenilənir, ödəniş təhvildə nağd.</span></li>
          </Reveal>
        </div>
      </section>
    </div>
  );
}

async function Campaigns() {
  const banners = await listBanners();
  if (!banners.ok || banners.data.length === 0) return null;
  return (
    <div className="campaigns">
      <div className="section-head">
        <h2>Kampaniyalar</h2>
        <Link href="/promokod" className="text-link">Promo kodlar</Link>
      </div>
      <BannerStage banners={banners.data} />
    </div>
  );
}

async function CatalogRail() {
  const [products, brands] = await Promise.all([listProducts({ pageSize: 12 }), listBrands()]);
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
        <h3>Rəflər hələ boşdur</h3>
        <p>Məhsullar dərc olunanda burada görünəcək. Bu arada təmirə müraciət edə bilərsən.</p>
      </div>
    );
  }
  const names = new Map(brands.ok ? brands.data.map((brand) => [brand.slug, brand.name]) : []);
  return (
    <ProductRail label="Kataloqdan məhsullar">
      {products.data.items.map((product) => (
        <div key={product.id} className="rail__item">
          <ProductCard product={product} brandName={product.brand ? names.get(product.brand) : undefined} />
        </div>
      ))}
    </ProductRail>
  );
}

function RailSkeleton() {
  return (
    <div className="rail__track" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="rail__item"><div className="skeleton" style={{ height: 380, borderRadius: 18 }} /></div>
      ))}
    </div>
  );
}
