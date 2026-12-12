"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Basket } from "@/lib/api/types";
import { categories } from "@/lib/catalog";
import { Logo, type Brand } from "../brand/logo";
import { BasketIcon, ChevronIcon, CloseIcon, MenuIcon, SearchIcon } from "../icons";
import { ProductVisual } from "../product-visual";
import { AccountMenu } from "./account-menu";
import { SearchDialog, type SearchDialogHandle } from "./search-dialog";

const links = [
  { href: "/pc-yig", label: "PC yığ" },
  { href: "/servis", label: "Servis" },
  { href: "/promokod", label: "Kampaniyalar" },
];

const megaArt = { computer: "desktop", component: "gpu", accessory: "headset" } as const;

/** Reads the route; must sit inside <Suspense> because dynamic routes resolve it at request time. */
export function SiteNavLive({ brand }: { brand: Brand }) {
  return <SiteNav pathname={usePathname()} brand={brand} />;
}

/** Without a pathname (the prerendered fallback) the bar renders in its solid state. */
export function SiteNav({ pathname, brand }: { pathname: string | null; brand: Brand }) {
  const [scrolled, setScrolled] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [basketCount, setBasketCount] = useState(0);
  const search = useRef<SearchDialogHandle>(null);
  const mobile = useRef<HTMLDialogElement>(null);
  const linkRow = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const hoverTimer = useRef<number>(0);
  const header = useRef<HTMLElement>(null);
  const overHero = pathname === "/" && !scrolled && !megaOpen;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close menus on navigation.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMegaOpen(false);
    mobile.current?.close();
  }, [pathname]);

  // "/" opens search, Escape closes the mega menu.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing = target.closest("input, textarea, select, [contenteditable='true']");
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        search.current?.open();
      }
      if (event.key === "Escape") setMegaOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close the mega menu on a click outside the header.
  useEffect(() => {
    if (!megaOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setMegaOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [megaOpen]);

  const refreshBasket = useCallback(async () => {
    try {
      const response = await fetch("/api/basket", { headers: { Accept: "application/json" }, cache: "no-store" });
      if (!response.ok) return setBasketCount(0);
      const basket = (await response.json()) as Basket;
      setBasketCount(basket.items.reduce((sum, line) => sum + line.quantity, 0));
    } catch {
      setBasketCount(0);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshBasket();
    window.addEventListener("basket:changed", refreshBasket);
    return () => window.removeEventListener("basket:changed", refreshBasket);
  }, [refreshBasket]);

  /** Slides the highlight pill under the hovered or focused link. */
  const movePill = (target: HTMLElement | null) => {
    const row = linkRow.current;
    if (!pill.current || !row) return;
    if (!target) {
      pill.current.style.opacity = "0";
      return;
    }
    const rowBox = row.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    pill.current.style.opacity = "1";
    pill.current.style.width = `${box.width}px`;
    pill.current.style.transform = `translateX(${box.left - rowBox.left}px)`;
  };

  const openMegaSoon = () => {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setMegaOpen(true), 120);
  };
  const closeMegaSoon = () => {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setMegaOpen(false), 220);
  };

  return (
    <header ref={header} className={`nav ${overHero ? "nav--clear" : "nav--solid"} ${megaOpen ? "nav--mega" : ""}`}>
      <a className="skip-link" href="#esas-mezmun">Əsas məzmuna keç</a>
      <div className="nav__bar shell">
        <button type="button" className="nav__icon nav__menu-button" aria-label="Menyunu aç" aria-haspopup="dialog" onClick={() => mobile.current?.showModal()}>
          <MenuIcon />
        </button>

        <Logo brand={brand} />

        <nav aria-label="Əsas naviqasiya" className="nav__primary" onMouseLeave={() => movePill(null)}>
          <div ref={linkRow} className="nav__links-wrap">
          <span ref={pill} className="nav__pill" aria-hidden="true" />
          <ul className="nav__links">
            <li onMouseEnter={openMegaSoon} onMouseLeave={closeMegaSoon}>
              <button
                type="button"
                className="nav__link"
                aria-expanded={megaOpen}
                aria-controls="mega-menu"
                onClick={(event) => {
                  window.clearTimeout(hoverTimer.current);
                  // Keyboard toggles; a pointer click never closes what hover just opened.
                  if (event.detail === 0) setMegaOpen((open) => !open);
                  else setMegaOpen(true);
                }}
                onMouseEnter={(event) => movePill(event.currentTarget)}
                onFocus={(event) => movePill(event.currentTarget)}
              >
                Mağaza <ChevronIcon className="nav__chevron" />
              </button>
            </li>
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="nav__link"
                  aria-current={pathname?.startsWith(link.href) ? "page" : undefined}
                  onMouseEnter={(event) => movePill(event.currentTarget)}
                  onFocus={(event) => movePill(event.currentTarget)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          </div>
        </nav>

        <div className="nav__actions">
          <button type="button" className="nav__search" aria-label="Məhsul axtar" aria-keyshortcuts="/" onClick={() => search.current?.open()}>
            <SearchIcon />
            <span className="nav__search-text">Axtar</span>
            <kbd aria-hidden="true">/</kbd>
          </button>
          <Link href="/sebet" className="nav__icon nav__basket" aria-label={basketCount > 0 ? `Səbət, ${basketCount} məhsul` : "Səbət"}>
            <BasketIcon />
            {basketCount > 0 && <span className="nav__badge counter-type">{basketCount > 99 ? "99+" : basketCount}</span>}
          </Link>
          <AccountMenu pathname={pathname} />
        </div>
      </div>

      <div id="mega-menu" className="mega" data-open={megaOpen} onMouseEnter={openMegaSoon} onMouseLeave={closeMegaSoon}>
        <div className="shell mega__grid">
          {categories.map((category) => (
            <Link key={category.id} href={`/mehsullar?kateqoriya=${category.id}`} className="mega__card" tabIndex={megaOpen ? 0 : -1}>
              <ProductVisual kind={megaArt[category.id]} className="mega__art" />
              <span className="mega__name">{category.label}</span>
              <span className="mega__blurb">{category.blurb}</span>
            </Link>
          ))}
          <Link href="/pc-yig" className="mega__card mega__card--build" tabIndex={megaOpen ? 0 : -1}>
            <span className="mega__name">PC yığ</span>
            <span className="mega__blurb">Səkkiz hissəni seç, uyğunluğu sayt yoxlasın.</span>
            <span className="mega__cta">Yığmağa başla</span>
          </Link>
        </div>
      </div>

      <dialog
        ref={mobile}
        className="mobile-nav"
        aria-label="Menyu"
        onClick={(event) => { if ((event.target as HTMLElement).closest("a")) mobile.current?.close(); }}
      >
        <div className="mobile-nav__head shell">
          <Logo brand={brand} onNavigate={() => mobile.current?.close()} />
          <button type="button" className="nav__icon" aria-label="Menyunu bağla" onClick={() => mobile.current?.close()}><CloseIcon /></button>
        </div>
        <nav aria-label="Mobil naviqasiya" className="shell mobile-nav__body">
          <ul className="mobile-nav__big">
            <li><Link href="/mehsullar">Mağaza</Link></li>
            {links.map((link) => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}
          </ul>
          <ul className="mobile-nav__small">
            {categories.map((category) => (
              <li key={category.id}><Link href={`/mehsullar?kateqoriya=${category.id}`}>{category.label}</Link></li>
            ))}
            <li><Link href="/hesab">Hesab</Link></li>
            <li><Link href="/hesab/sifarisler">Sifarişlərim</Link></li>
          </ul>
        </nav>
      </dialog>

      <SearchDialog ref={search} />
    </header>
  );
}
