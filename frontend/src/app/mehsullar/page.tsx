import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilterDrawer } from "@/components/catalog/filter-drawer";
import { FilterPanel, activeFilterChips } from "@/components/catalog/filter-panel";
import { ProductCard, ProductGridSkeleton } from "@/components/product-card";
import { listBrands, listFilters, listProducts } from "@/lib/api/server";
import { catalogHref, categories, parseCatalogParams } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Məhsullar",
  description: "Hazır kompüterlər, ehtiyat hissələri və aksesuarlar. Marka və texniki göstəricilərə görə süzün.",
};

export default function CatalogPage(props: PageProps<"/mehsullar">) {
  return (
    <div className="shell">
      <Suspense fallback={<CatalogFallback />}>
        <Catalog searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

function CatalogFallback() {
  return (
    <>
      <header className="page-head">
        <h1>Məhsullar</h1>
      </header>
      <div className="catalog-layout">
        <div className="filter-aside skeleton" style={{ minHeight: 320 }} aria-hidden="true" />
        <div aria-live="polite">
          <p className="visually-hidden">Məhsullar yüklənir</p>
          <ProductGridSkeleton count={9} />
        </div>
      </div>
    </>
  );
}

async function Catalog({ searchParams }: { searchParams: PageProps<"/mehsullar">["searchParams"] }) {
  const params = parseCatalogParams(await searchParams);
  const [products, brands, filters] = await Promise.all([
    listProducts({ ...params, pageSize: 24 }),
    listBrands(),
    listFilters(),
  ]);

  const brandList = brands.ok ? brands.data.filter((brand) => brand.enabled) : [];
  const filterList = filters.ok ? filters.data.filter((filter) => filter.enabled && filter.values.length > 0) : [];
  const brandNames = new Map(brandList.map((brand) => [brand.slug, brand.name]));
  const chips = activeFilterChips(params, brandList, filterList);
  const category = categories.find((item) => item.id === params.category);
  const title = params.q ? `“${params.q}” üzrə nəticələr` : category?.label ?? "Bütün məhsullar";
  const panel = <FilterPanel params={params} brands={brandList} filters={filterList} />;

  return (
    <>
      <header className="page-head">
        <nav className="breadcrumbs" aria-label="Yol">
          <ol>
            <li><Link href="/">Ana səhifə</Link></li>
            <li><Link href="/mehsullar">Məhsullar</Link></li>
            {category && <li aria-current="page">{category.label}</li>}
          </ol>
        </nav>
        <h1>{title}</h1>
        <form action="/mehsullar" className="catalog-search" role="search">
          <label htmlFor="catalog-q" className="visually-hidden">Kataloqda axtar</label>
          <input id="catalog-q" name="q" type="search" defaultValue={params.q} placeholder="Məsələn, RTX 4060 və ya 32 GB DDR5" maxLength={100} />
          {params.category && <input type="hidden" name="kateqoriya" value={params.category} />}
          {params.brand && <input type="hidden" name="marka" value={params.brand} />}
          {params.filters.map((filter) => <input key={filter} type="hidden" name="filtr" value={filter} />)}
          <button type="submit" className="button button--navy">Axtar</button>
        </form>
      </header>

      <div className="catalog-layout">
        <aside className="filter-aside" aria-label="Filtrlər">{panel}</aside>

        <section aria-label="Nəticələr">
          <div className="catalog-toolbar">
            <FilterDrawer activeCount={chips.length}>{panel}</FilterDrawer>
            {chips.length > 0 && (
              <ul className="chips" aria-label="Seçilmiş filtrlər">
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <Link href={chip.removeHref} className="chip" aria-label={`${chip.label} filtrini sil`}>
                      {chip.label}<span aria-hidden="true">×</span>
                    </Link>
                  </li>
                ))}
                <li><Link href="/mehsullar" className="text-link chips__clear">Hamısını sil</Link></li>
              </ul>
            )}
          </div>

          {!products.ok ? (
            <div className="state state--error" role="alert">
              <h2>Məhsullar yüklənmədi</h2>
              <p>{products.status === 400 ? "Filtr dəyərlərindən biri artıq mövcud deyil. Filtrləri sıfırlayıb yenidən seçin." : "Server cavab vermədi. Səhifəni bir az sonra yeniləyin."}</p>
              <Link href="/mehsullar" className="button button--navy">Filtrləri sıfırla</Link>
            </div>
          ) : products.data.items.length === 0 ? (
            <div className="state" role="status">
              <h2>Uyğun məhsul tapılmadı</h2>
              <p>{params.q ? "Axtarış sözünü qısaldın və ya başqa marka adı yazın." : "Seçilmiş filtrlərə uyğun məhsul yoxdur. Bir filtri silib yenidən baxın."}</p>
              {chips.length > 0 && <Link href="/mehsullar" className="button button--navy">Bütün məhsullara bax</Link>}
            </div>
          ) : (
            <>
              <div className="product-grid product-grid--catalog">
                {products.data.items.map((product) => (
                  <ProductCard key={product.id} product={product} brandName={product.brand ? brandNames.get(product.brand) : undefined} />
                ))}
              </div>
              {(params.page > 1 || products.data.hasMore) && (
                <nav className="pagination" aria-label="Səhifələr">
                  {params.page > 1 ? <Link className="button button--ghost" href={catalogHref({ ...params, page: params.page - 1 })}>Əvvəlki səhifə</Link> : <span />}
                  <span className="pagination__current">Səhifə {params.page}</span>
                  {products.data.hasMore ? <Link className="button button--ghost" href={catalogHref({ ...params, page: params.page + 1 })}>Növbəti səhifə</Link> : <span />}
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
