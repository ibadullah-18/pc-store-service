"use client";

import Link from "next/link";
import { forwardRef, useImperativeHandle, useRef } from "react";
import { categories } from "@/lib/catalog";
import { CloseIcon, SearchIcon } from "../icons";

const quickTerms = ["RTX", "Ryzen", "DDR5", "NVMe SSD", "Monitor", "Klaviatura"];

export type SearchDialogHandle = { open: () => void };

/** Full-width search sheet. Submits to the shareable catalog URL. */
export const SearchDialog = forwardRef<SearchDialogHandle>(function SearchDialog(_, ref) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    open() {
      dialog.current?.showModal();
      requestAnimationFrame(() => input.current?.focus());
    },
  }));

  const close = () => dialog.current?.close();

  return (
    <dialog
      ref={dialog}
      className="search-sheet"
      aria-label="Məhsul axtarışı"
      onClick={(event) => {
        if (event.target === dialog.current || (event.target as HTMLElement).closest("a")) close();
      }}
    >
      <div className="search-sheet__panel">
        <form action="/mehsullar" role="search" className="search-sheet__form" onSubmit={() => close()}>
          <SearchIcon className="search-sheet__icon" />
          <label htmlFor="site-search" className="visually-hidden">Məhsul, marka və ya SKU</label>
          <input
            ref={input}
            id="site-search"
            name="q"
            type="search"
            placeholder="Nə axtarırsan? Məsələn, RTX 4070"
            maxLength={100}
            autoComplete="off"
            enterKeyHint="search"
            required
          />
          <button type="submit" className="button button--signal search-sheet__submit">Axtar</button>
          <button type="button" className="icon-button search-sheet__close" aria-label="Axtarışı bağla" onClick={close}>
            <CloseIcon />
          </button>
        </form>
        <div className="search-sheet__suggest">
          <p className="search-sheet__label">Tez axtarış</p>
          <ul>
            {quickTerms.map((term) => (
              <li key={term}><Link href={`/mehsullar?q=${encodeURIComponent(term)}`} className="search-chip">{term}</Link></li>
            ))}
          </ul>
          <p className="search-sheet__label">Kateqoriyalar</p>
          <ul>
            {categories.map((category) => (
              <li key={category.id}><Link href={`/mehsullar?kateqoriya=${category.id}`} className="search-chip search-chip--soft">{category.label}</Link></li>
            ))}
          </ul>
        </div>
      </div>
    </dialog>
  );
});
