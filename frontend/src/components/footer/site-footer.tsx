import Link from "next/link";
import { Suspense } from "react";
import { getFooter, getStoreSettings, listPages } from "@/lib/api/server";
import { categories } from "@/lib/catalog";
import { whatsAppLink } from "@/lib/format";
import { Logo, type Brand } from "../brand/logo";

export function SiteFooter({ brand }: { brand: Brand }) {
  return (
    <footer className="footer">
      <FrameGraph />
      <div className="shell footer__grid">
        <div className="footer__intro">
          <p className="footer__pitch">Oyun kompüterləri, hissələr və təmir. Bir mağazada.</p>
          <Link href="/pc-yig" className="button button--signal">Öz PC-ni yığ</Link>
        </div>
        <nav aria-label="Mağaza" className="footer__col">
          <h2 className="footer__title">Mağaza</h2>
          <ul>
            {categories.map((category) => (
              <li key={category.id}><Link href={`/mehsullar?kateqoriya=${category.id}`}>{category.label}</Link></li>
            ))}
            <li><Link href="/pc-yig">PC yığ</Link></li>
            <li><Link href="/promokod">Kampaniyalar</Link></li>
          </ul>
        </nav>
        <nav aria-label="Servis və hesab" className="footer__col">
          <h2 className="footer__title">Servis və hesab</h2>
          <ul>
            <li><Link href="/servis">Kompüter təmiri</Link></li>
            <li><Link href="/servis/yeni">Təmirə müraciət</Link></li>
            <li><Link href="/hesab">Hesab</Link></li>
            <li><Link href="/hesab/sifarisler">Sifarişlərim</Link></li>
          </ul>
        </nav>
        <Suspense fallback={<div className="footer__col" aria-hidden="true" />}>
          <FooterContact />
        </Suspense>
      </div>
      <div className="shell footer__mark" aria-hidden="true">
        <Logo brand={brand} size="xl" />
      </div>
      <div className="shell footer__base">
        <p>© {brand.name}</p>
        <p>Ödəniş yalnız nağd, sifariş təhvil verilərkən.</p>
      </div>
    </footer>
  );
}

async function FooterContact() {
  const [footer, settings, pages] = await Promise.all([getFooter(), getStoreSettings(), listPages()]);
  const data = footer.ok ? footer.data : null;
  const phones = data?.phones?.filter(Boolean) ?? [];
  const social = data?.socialLinks ?? [];
  const links = [...(data?.links ?? [])];
  const sitePages = pages.ok ? pages.data : [];
  const whatsapp = settings.ok ? whatsAppLink(settings.data.whatsAppNumber) : null;
  const hasContact = phones.length > 0 || data?.email || data?.address || whatsapp || social.length > 0;
  const hasInfo = links.length > 0 || sitePages.length > 0;
  if (!hasContact && !hasInfo) return null;

  return (
    <div className="footer__col">
      {hasContact && (
        <>
          <h2 className="footer__title">Əlaqə</h2>
          <address>
            <ul>
              {phones.map((phone) => <li key={phone}><a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a></li>)}
              {data?.email && <li><a href={`mailto:${data.email}`}>{data.email}</a></li>}
              {whatsapp && <li><a href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp ilə yaz</a></li>}
              {social.map((link) => <li key={link.url}><FooterLink {...link} /></li>)}
              {data?.address && <li className="footer__address">{data.address}</li>}
            </ul>
          </address>
        </>
      )}
      {hasInfo && (
        <>
          <h2 className="footer__title footer__title--spaced">Məlumat</h2>
          <ul>
            {sitePages.map((page) => <li key={page.slug}><Link href={`/sehife/${page.slug}`}>{page.title}</Link></li>)}
            {links.map((link) => <li key={link.url}><FooterLink {...link} /></li>)}
          </ul>
        </>
      )}
    </div>
  );
}

function FooterLink({ label, url }: { label: string; url: string }) {
  if (url.startsWith("/") && !url.startsWith("//")) return <Link href={url}>{label}</Link>;
  if (!url.startsWith("https://")) return <span>{label}</span>;
  return <a href={url} target="_blank" rel="noopener noreferrer">{label}</a>;
}

/** Decorative frame-time trace scrolling across the top of the footer. */
function FrameGraph() {
  const width = 1200;
  const points = Array.from({ length: 121 }, (_, index) => {
    const x = (index / 120) * width;
    const wave = Math.sin(index * 0.9) * 4 + Math.sin(index * 0.23) * 6;
    const spike = index % 37 === 11 ? -26 : index % 23 === 5 ? -14 : 0;
    return `${x.toFixed(1)},${(46 + wave + spike).toFixed(1)}`;
  }).join(" ");

  return (
    <div className="frame-graph" aria-hidden="true">
      <svg viewBox={`0 0 ${width * 2} 80`} preserveAspectRatio="none">
        <polyline points={points} />
        <polyline points={points} transform={`translate(${width} 0)`} />
      </svg>
    </div>
  );
}
