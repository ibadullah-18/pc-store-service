"use client";

import Link from "next/link";
import { useRef } from "react";
import { CloseIcon, MenuIcon } from "./icons";

type Props = {
  categories: { id: string; label: string }[];
  links: { href: string; label: string; featured?: boolean }[];
};

/**
 * Mobile navigation in a native modal <dialog>: the browser traps focus,
 * closes on Escape and returns focus to the menu button.
 */
export function MobileMenu({ categories, links }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" className="menu-button" aria-label="Menyunu aç" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <MenuIcon />
      </button>
      <dialog
        ref={dialog}
        className="drawer drawer--left"
        aria-label="Menyu"
        onClick={(event) => {
          // Backdrop click and any navigation link close the drawer.
          if (event.target === dialog.current || (event.target as HTMLElement).closest("a")) close();
        }}
      >
        <div className="drawer__panel">
          <div className="drawer__head">
            <p className="drawer__title">Menyu</p>
            <button type="button" className="icon-button" aria-label="Menyunu bağla" onClick={close}><CloseIcon /></button>
          </div>
          <nav aria-label="Mobil naviqasiya">
            <ul className="drawer__links">
              {links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={link.featured ? "drawer__link drawer__link--featured" : "drawer__link"}>{link.label}</Link>
                </li>
              ))}
            </ul>
            <p className="drawer__group">Kateqoriyalar</p>
            <ul className="drawer__links">
              {categories.map((category) => (
                <li key={category.id}>
                  <Link href={`/mehsullar?kateqoriya=${category.id}`} className="drawer__link">{category.label}</Link>
                </li>
              ))}
            </ul>
            <ul className="drawer__links drawer__links--secondary">
              <li><Link href="/hesab" className="drawer__link">Hesab</Link></li>
              <li><Link href="/hesab/sifarisler" className="drawer__link">Sifarişlərim</Link></li>
            </ul>
          </nav>
        </div>
      </dialog>
    </>
  );
}
