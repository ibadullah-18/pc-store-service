import Link from "next/link";
import { Suspense } from "react";
import { getFooter, getStoreSettings, listPages } from "@/lib/api/server";
import { categories } from "@/lib/catalog";
import { whatsAppLink } from "@/lib/format";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell site-footer__grid">
        <nav aria-label="Mağaza" className="footer-col">
          <h2 className="footer-col__title">Mağaza</h2>
          <ul>
            {categories.map((category) => (
              <li key={category.id}><Link href={`/mehsullar?kateqoriya=${category.id}`}>{category.label}</Link></li>
            ))}
            <li><Link href="/pc-yig">PC yığ</Link></li>
            <li><Link href="/promokod">Kampaniyalar</Link></li>
          </ul>
        </nav>
        <nav aria-label="Servis və hesab" className="footer-col">
          <h2 className="footer-col__title">Servis</h2>
          <ul>
            <li><Link href="/servis">Kompüter təmiri</Link></li>
            <li><Link href="/servis/yeni">Müraciət et</Link></li>
            <li><Link href="/hesab/sifarisler">Sifarişlərim</Link></li>
          </ul>
        </nav>
        <Suspense fallback={<div className="footer-col" aria-hidden="true" />}>
          <FooterContent />
        </Suspense>
      </div>
      <div className="shell site-footer__base">
        <p>Ödəniş yalnız nağd, sifariş təhvil verilərkən.</p>
      </div>
    </footer>
  );
}

async function FooterContent() {
  const [footer, settings, pages] = await Promise.all([getFooter(), getStoreSettings(), listPages()]);
  const data = footer.ok ? footer.data : null;
  const phones = data?.phones?.filter(Boolean) ?? [];
  const social = data?.socialLinks ?? [];
  const links = data?.links ?? [];
  const sitePages = pages.ok ? pages.data : [];
  const whatsapp = settings.ok ? whatsAppLink(settings.data.whatsAppNumber) : null;
  const hasContact = phones.length > 0 || data?.email || data?.address || whatsapp;

  return (
    <>
      {hasContact && (
        <div className="footer-col">
          <h2 className="footer-col__title">Əlaqə</h2>
          <address>
            <ul>
              {phones.map((phone) => <li key={phone}><a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a></li>)}
              {data?.email && <li><a href={`mailto:${data.email}`}>{data.email}</a></li>}
              {whatsapp && <li><a href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp ilə yaz</a></li>}
              {data?.address && <li className="footer-address">{data.address}</li>}
            </ul>
          </address>
        </div>
      )}
      {(links.length > 0 || sitePages.length > 0 || social.length > 0) && (
        <nav aria-label="Məlumat" className="footer-col">
          <h2 className="footer-col__title">Məlumat</h2>
          <ul>
            {sitePages.map((page) => <li key={page.slug}><Link href={`/sehife/${page.slug}`}>{page.title}</Link></li>)}
            {links.map((link) => <li key={link.url}><FooterLink {...link} /></li>)}
            {social.map((link) => <li key={link.url}><FooterLink {...link} /></li>)}
          </ul>
        </nav>
      )}
    </>
  );
}

function FooterLink({ label, url }: { label: string; url: string }) {
  if (url.startsWith("/") && !url.startsWith("//")) return <Link href={url}>{label}</Link>;
  if (!url.startsWith("https://")) return <span>{label}</span>;
  return <a href={url} target="_blank" rel="noopener noreferrer">{label}</a>;
}
