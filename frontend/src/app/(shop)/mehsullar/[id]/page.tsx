import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddToBasket } from "@/components/add-to-basket";
import { WhatsAppIcon } from "@/components/icons";
import { ProductGallery } from "@/components/product/product-gallery";
import { getProduct, getStoreSettings, listBrands, listFilters } from "@/lib/api/server";
import { categories, productKind, stockText } from "@/lib/catalog";
import { formatPrice, whatsAppLink } from "@/lib/format";

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata(props: PageProps<"/mehsullar/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  if (!guid.test(id)) return { title: "Məhsul tapılmadı" };
  const product = await getProduct(id);
  if (!product.ok) return { title: "Məhsul" };
  return { title: product.data.name, description: product.data.description ?? undefined };
}

export default function ProductPage(props: PageProps<"/mehsullar/[id]">) {
  return (
    <div className="shell">
      <Suspense fallback={<ProductFallback />}>
        <ProductContent params={props.params} />
      </Suspense>
    </div>
  );
}

function ProductFallback() {
  return (
    <div className="product-layout product-layout--loading" aria-busy="true">
      <p className="visually-hidden" role="status">Məhsul yüklənir</p>
      <div className="product-stage skeleton" />
      <div className="product-buy">
        <div className="skeleton" style={{ height: 16, width: "30%" }} />
        <div className="skeleton" style={{ height: 40, width: "90%", marginTop: 14 }} />
        <div className="skeleton" style={{ height: 34, width: "40%", marginTop: 28 }} />
        <div className="skeleton" style={{ height: 48, width: "100%", marginTop: 28 }} />
      </div>
    </div>
  );
}

async function ProductContent({ params }: { params: PageProps<"/mehsullar/[id]">["params"] }) {
  const { id } = await params;
  if (!guid.test(id)) notFound();

  const [result, settings, brands, filters] = await Promise.all([getProduct(id), getStoreSettings(), listBrands(), listFilters()]);
  if (!result.ok && result.status === 404) notFound();
  if (!result.ok) {
    return (
      <div className="state state--error product-error" role="alert">
        <h1 className="state__title">Məhsul yüklənmədi</h1>
        <p>Server cavab vermədi. Səhifəni bir az sonra yeniləyin.</p>
        <Link href="/mehsullar" className="button button--navy">Kataloqa qayıt</Link>
      </div>
    );
  }

  const product = result.data;
  const stock = stockText(product);
  const category = categories.find((item) => item.id === product.category);
  const brandName = brands.ok ? brands.data.find((brand) => brand.slug === product.brand)?.name : undefined;
  const filterNames = new Map(filters.ok ? filters.data.map((filter) => [filter.key, filter.name]) : []);
  const whatsapp = whatsAppLink(
    settings.ok ? settings.data.whatsAppNumber : null,
    `Salam! "${product.name}" (SKU ${product.sku}) haqqında soruşmaq istəyirəm.`,
  );
  const specRows = [
    ...(product.details ?? []),
    ...(product.filters ?? []).map((item) => ({ label: filterNames.get(item.key) ?? item.key, value: item.value })),
  ];

  return (
    <>
      <nav className="breadcrumbs product-crumbs" aria-label="Yol">
        <ol>
          <li><Link href="/mehsullar">Məhsullar</Link></li>
          {category && <li><Link href={`/mehsullar?kateqoriya=${category.id}`}>{category.label}</Link></li>}
          <li aria-current="page">{product.name}</li>
        </ol>
      </nav>

      <div className="product-layout">
        <ProductGallery media={product.media ?? []} kind={productKind(product)} productName={product.name} />

        <div className="product-buy">
          {product.brand && (
            <Link href={`/mehsullar?marka=${product.brand}`} className="product-buy__brand">{brandName ?? product.brand}</Link>
          )}
          <h1 className="product-buy__name">{product.name}</h1>
          <p className="product-buy__sku">SKU {product.sku}</p>

          <div className="product-buy__box">
            <p className="price product-buy__price">{formatPrice(product.priceMinor)}</p>
            <p className={`stock stock--${stock.tone}`}>{stock.text}</p>
            <AddToBasket productId={product.id} productName={product.name} inStock={product.stock > 0} />
            {whatsapp && (
              <a href={whatsapp} className="button button--whatsapp button--block" target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon />WhatsApp ilə soruş
              </a>
            )}
            <p className="product-buy__payment">Ödəniş çatdırılmada nağd. Sifariş təsdiqlənənə qədər məhsul sizin üçün rezerv olunur.</p>
          </div>
        </div>
      </div>

      <div className="product-info">
        {product.description && (
          <section aria-labelledby="about-title" className="product-info__block">
            <h2 id="about-title">Təsvir</h2>
            <p className="product-info__text">{product.description}</p>
          </section>
        )}
        {specRows.length > 0 && (
          <section aria-labelledby="spec-title" className="product-info__block">
            <h2 id="spec-title">Texniki məlumat</h2>
            <dl className="spec-list">
              {specRows.map((row, index) => (
                <div key={`${row.label}-${index}`} className="spec-list__row">
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </>
  );
}
