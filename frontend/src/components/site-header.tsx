import Link from "next/link";
import { Suspense } from "react";
import { getStoreSettings } from "@/lib/api/server";
import { categories } from "@/lib/catalog";
import { BasketIcon, SearchIcon, UserIcon } from "./icons";
import { MobileMenu } from "./mobile-menu";

const primaryLinks = [
  { href: "/mehsullar", label: "Mağaza" },
  { href: "/pc-yig", label: "PC yığ", featured: true },
  { href: "/servis", label: "Servis" },
  { href: "/promokod", label: "Kampaniyalar" },
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="skip-link" href="#esas-mezmun">Əsas məzmuna keç</a>
      <div className="header-bar">
        <div className="shell header-bar__inner">
          <MobileMenu categories={categories.map(({ id, label }) => ({ id, label }))} links={primaryLinks} />
          <Suspense fallback={<Wordmark name="KomputerServis" />}>
            <StoreWordmark />
          </Suspense>
          <SearchForm />
          <nav className="header-actions" aria-label="Hesab və səbət">
            <Link href="/hesab" className="header-action">
              <UserIcon /><span>Hesab</span>
            </Link>
            <Link href="/sebet" className="header-action">
              <BasketIcon /><span>Səbət</span>
            </Link>
          </nav>
        </div>
      </div>
      <nav className="header-nav" aria-label="Əsas naviqasiya">
        <div className="shell header-nav__inner">
          <ul className="header-nav__links">
            {primaryLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={link.featured ? "nav-link nav-link--featured" : "nav-link"}>{link.label}</Link>
              </li>
            ))}
          </ul>
          <ul className="header-nav__categories" aria-label="Kateqoriyalar">
            {categories.map((category) => (
              <li key={category.id}>
                <Link href={`/mehsullar?kateqoriya=${category.id}`} className="nav-link nav-link--quiet">{category.label}</Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </header>
  );
}

function SearchForm() {
  return (
    <form className="header-search" action="/mehsullar" role="search">
      <label htmlFor="header-search" className="visually-hidden">Məhsul axtar</label>
      <input id="header-search" name="q" type="search" placeholder="Məhsul, marka və ya SKU axtar" maxLength={100} autoComplete="off" enterKeyHint="search" />
      <button type="submit" aria-label="Axtar"><SearchIcon /></button>
    </form>
  );
}

async function StoreWordmark() {
  const settings = await getStoreSettings();
  const name = settings.ok ? settings.data.storeName : "KomputerServis";
  const logo = settings.ok ? settings.data.logoUrl : null;
  return <Wordmark name={name} logo={logo} />;
}

function Wordmark({ name, logo }: { name: string; logo?: string | null }) {
  return (
    <Link className="wordmark" href="/" aria-label={`${name}, ana səhifə`}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin-provided HTTPS logo on any host
        <img src={logo} alt="" className="wordmark__logo" />
      ) : (
        <span className="wordmark__mark" aria-hidden="true">
          <svg viewBox="0 0 32 32"><rect x="9" y="3" width="14" height="26" rx="2" fill="none" stroke="currentColor" strokeWidth="2.4" /><circle cx="19" cy="8" r="2" fill="var(--signal)" /></svg>
        </span>
      )}
      <span className="wordmark__name">{name}</span>
    </Link>
  );
}
